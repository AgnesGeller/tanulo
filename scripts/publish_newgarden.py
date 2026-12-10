"""Ellenőrzött, képpel rendelkező New Garden-forrásadatok helyi appmodullá alakítása."""
from io import BytesIO
import json
import os
import sys
from pathlib import Path
from tempfile import NamedTemporaryFile
import re

ROOT=Path(__file__).resolve().parents[1]


# A New Garden termékcsoportjai a nyilvános adatlap azonosítójából.
CATEGORIES={
    'nb':'Bambuszok', 'nc':'Díszcserjék', 'nv':'Évelő növények',
    'nf':'Díszfák', 'ng':'Gyümölcstermők', 'nk':'Örökzöld fenyő- és tujafélék',
    'nm':'Mediterrán növények', 'nr':'Rózsák', 'nz':'Zöldségek',
}


def plant_category(source_url):
    code=re.search(r'-([a-z]{2})[0-9]{10,}/?(?:[?#].*)?$',source_url)
    return CATEGORIES.get(code[1],'Egyéb növények') if code else 'Egyéb növények'


def compress_photo(source, destination, max_side, byte_limit):
    try:
        from PIL import Image, ImageOps
    except ModuleNotFoundError:
        cache=Path(os.environ.get('TEMP','/tmp'))/'tanulo-newgarden-cache'/'image-tools'
        sys.path.insert(0,str(cache))
        from PIL import Image, ImageOps
    with Image.open(source) as original:
        photo=ImageOps.exif_transpose(original).convert('RGB')
    photo.thumbnail((max_side,max_side),Image.Resampling.LANCZOS)
    while True:
        for quality in (76,68,60,52):
            buffer=BytesIO()
            photo.save(buffer,format='WEBP',quality=quality,method=4)
            if buffer.tell()<=byte_limit:
                destination.write_bytes(buffer.getvalue())
                return
        photo.thumbnail(tuple(max(1,dimension*4//5) for dimension in photo.size),Image.Resampling.LANCZOS)


def optimize_photos(records):
    for record in records:
        if not record['image']:
            continue
        original=ROOT/record['image']
        photo_dir=ROOT/'assets'/'catalog'
        photo_dir.mkdir(parents=True,exist_ok=True)
        large=photo_dir/(record['id']+'-zoom.webp')
        thumbnail=photo_dir/(record['id']+'-thumb.webp')
        for target,side,limit in ((large,960,90),(thumbnail,320,18)):
            if not target.is_file() or target.stat().st_mtime < original.stat().st_mtime:
                temporary=target.with_suffix('.tmp')
                compress_photo(original,temporary,side,limit*1024)
                temporary.replace(target)
        record['image']=large.relative_to(ROOT).as_posix()
        record['thumbnail']=thumbnail.relative_to(ROOT).as_posix()


def latin_key(value):
    return re.sub(r'\s+',' ',value.replace('×','x')).strip().casefold()


def read_published():
    target=ROOT/'js'/'plant-catalog.js'
    if not target.exists():return []
    source=target.read_text(encoding='utf-8').split('export const IMPORTED_PLANTS = ',1)[1]
    return json.loads(source.strip().removesuffix(';'))


def merge_records(previous, fresh):
    records={latin_key(r['latin']):r for r in previous}
    for r in fresh:
        key=latin_key(r['latin'])
        if key in records:
            old=records[key]
            r={**r,'id':old['id'],'aliases':list(dict.fromkeys(old['aliases']+r['aliases']))}
        records[key]=r
    return list(records.values())


def describe(values):
    paragraphs=[]
    needs=[]
    light={'Napra':'Napos helyre való.',
           'Napra vagy félárnyékba':'Napos és félárnyékos helyre is ültethető.',
           'Félárnyékba':'Félárnyékos fekvést kedvel.',
           'Árnyéktűrő':'Árnyékot is tűrő növény.'}
    water={'Szárazságtűrő':'Szárazságtűrő.',
           'Közepesen vízigényes':'Vízigénye közepes.',
           'Vízigényes':'Vízigényes növény.',
           'Vizi/Mocsári':'Vízi vagy mocsári környezetbe való.'}
    if values.get('Fényigény') in light:needs.append(light[values['Fényigény']])
    if values.get('Vízigény') in water:needs.append(water[values['Vízigény']])
    if needs:paragraphs.append(' '.join(needs))
    size=[]
    if values.get('Várható magasság'):size.append('Várható kifejlett magassága '+values['Várható magasság']+'.')
    if values.get('Szélesség'):size.append('Szélessége '+values['Szélesség']+'.')
    if size:paragraphs.append(' '.join(size))
    ornament=[]
    for key,prefix in [('Téli lombtartás','Lombtartása'),('Lombszín','Lombszíne'),('Virágszín','Virágszíne'),('Virágzási idő','Virágzási időszaka')]:
        if values.get(key):ornament.append(prefix+' '+values[key][0].lower()+values[key][1:]+'.')
    if ornament:paragraphs.append(' '.join(ornament))
    return paragraphs


def recall_question(plant_id, values, facts):
    questions=[]
    foliage=values.get('Téli lombtartás','').casefold()
    if foliage in {'örökzöld','lombhullató','félörökzöld','télizöld'}:
        questions.append(['A növény lombtartása: ___.',[foliage],foliage])

    light=values.get('Fényigény','').casefold()
    light_answers={
        'napra':['napos'],
        'félárnyékba':['félárnyékos'],
        'napra vagy félárnyékba':['félárnyékos'],
        'árnyéktűrő':['árnyékos','árnyas'],
    }
    if light in light_answers:
        prompt=('Napos hely mellett ___ fekvésbe is ültethető.' if light=='napra vagy félárnyékba'
                else 'A növény ___ fekvésbe is ültethető.')
        answers=light_answers[light]
        questions.append([prompt,answers,answers[0]])

    water=values.get('Vízigény','').casefold()
    if water=='közepesen vízigényes':
        questions.append(['A növény vízigénye: ___.',['közepes','közepesen vízigényes'],'közepes'])
    elif water in {'szárazságtűrő','vízigényes'}:
        questions.append(['A növény vízellátás szerinti jellemzése: ___.',[water],water])

    for label in ('Virágszín','Virágzási idő','Várható magasság'):
        answer=values.get(label,'').strip()
        if answer and len(answer)<=120 and any(c.isalnum() for c in answer):
            questions.append([f'{label}: ___.',[answer],answer])

    if questions:
        return questions[int(plant_id[-8:],16)%len(questions)]
    for fact in facts:
        answer=fact['value'].strip()
        if 0<len(answer)<=120 and any(c.isalnum() for c in answer):
            return [f"{fact['label']}: ___.",[answer],answer]
    raise ValueError('Nincs értelmes, rövid válasszal tanítható jellemző.')


def public_text(value):
    return re.sub(r'\bNew[ -]*Garden\b', 'a növény', value, flags=re.IGNORECASE)


# Külön ellenőrzött fotók az adatlapokon kép nélkül szereplő növényekhez.
PHOTO_FALLBACKS={
    'ng-68d8f90fdeb987a1': "Erica darleyensis 'Darley Dale'",
}
PHOTO_EXCLUSIONS={
    'ng-d94244f02973a5b7': "Erica carnea 'Winter Ladies' mix",
}


def omit_photo(source):
    return source.get('id') in PHOTO_EXCLUSIONS and source.get('latin') == PHOTO_EXCLUSIONS[source['id']]


def can_list_plant(source):
    return bool(source.get('facts') and source.get('name') and source.get('latin'))


def catalog_photo(source):
    entry=PHOTO_FALLBACKS.get(source.get('id'))
    if source.get('image') or entry is None or source.get('latin') != entry:
        return {}
    base='assets/catalog/'+source['id']
    photo={'image':base+'-zoom.webp','thumbnail':base+'-thumb.webp'}
    return photo if all((ROOT/path).is_file() for path in photo.values()) else {}


def plant_record(source, include_task=True):
    if not re.fullmatch(r'ng-[0-9a-f]{16}',source.get('id','')):
        raise ValueError('Hibás növényazonosító.')
    if not source.get('facts') or not source.get('name') or not source.get('latin'):
        raise ValueError('Hiányos növényadat.')
    excluded=omit_photo(source)
    fallback=catalog_photo(source)
    image='' if excluded else source.get('image') or fallback.get('image','')
    path=(ROOT/image).resolve()
    if image and not fallback and not (image.startswith('assets/newgarden/') and path.is_relative_to(ROOT/'assets'/'newgarden') and path.is_file()):
        raise ValueError('Hiányzó vagy nem helyi növényfotó.')
    facts=source['facts']
    if any(not isinstance(f.get('label'),str) or not isinstance(f.get('value'),str) or not f['value'].strip() for f in facts):
        raise ValueError('Hibás jellemzőadat.')
    values={f['label']:f['value'] for f in facts}
    # Saját, a forrás jellemzőtáblájából összeállított tényszerű szöveg.
    lines=[f"{f['label']}: {f['value'].rstrip('.')}." for f in facts]
    light=values.get('Fényigény','')
    notes_path=ROOT/'data'/'newgarden-notes.json'
    notes=json.loads(notes_path.read_text(encoding='utf-8')).get(source['latin'],{}) if notes_path.exists() else {}
    task={}
    if include_task and image:
        gap=notes.get('gap') or recall_question(source['id'],values,facts)
        if not all(0<len(a)<=120 for a in gap[1]):
            raise ValueError('A válasz nem fér el a feladat válaszmezőjében.')
        task['gap']=gap
    return {'id':source['id'],'name':source['name'],'latin':source['latin'],
            'aliases':[source['name']],'category':plant_category(source.get('sourceUrl','')),'image':image,
            'facts':facts,'description':[public_text(line) for line in notes.get('description',describe(values) or lines)],'light':light,'water':values.get('Vízigény',''),
            'size':values.get('Várható magasság',''),'bloom':values.get('Virágzási idő',''),
            'care':notes.get('care',' '.join(lines)),'health':'','clue':notes.get('clue',' · '.join(lines[:3])),
            **fallback,**task,'catalogEntry':True}


def write_module(path, content):
    if path.exists() and path.read_text(encoding='utf-8')==content:return
    with NamedTemporaryFile(mode='w',encoding='utf-8',dir=path.parent,delete=False) as handle:
        temporary=Path(handle.name)
        handle.write(content)
    try:
        temporary.replace(path)
    finally:
        temporary.unlink(missing_ok=True)


def publish(require_complete=False, catalog_only=False):
    document=json.loads((ROOT/'data'/'newgarden-source-facts.json').read_text(encoding='utf-8'))
    if catalog_only:
        records={p['id']:p for p in read_published() if not require_complete or 'gap' in p}
        if require_complete:
            records={p['id']:p for p in read_published() if 'gap' in p}
        updated=[]
        for plant in document['plants']:
            if not require_complete and not can_list_plant(plant):continue
            record=plant_record(plant,include_task=False)
            old=records.get(record['id'],{})
            if record['image'] and 'gap' in old:record['gap']=old['gap']
            if require_complete:updated.append(record)
            else:records[record['id']]=record
        records=updated if require_complete else list(records.values())
    elif require_complete:
        records=[plant_record(plant) for plant in document['plants']]
    else:
        fresh=[]
        for p in document['plants']:
            if not can_list_plant(p):continue
            try:fresh.append(plant_record(p))
            except ValueError as error:print(f"Ellenőrzésre félretéve: {p.get('latin','')} – {error}")
        records=merge_records(read_published(),fresh)
    if not records:raise ValueError('Nincs publikálható növény.')
    if len({r['id'] for r in records})!=len(records):raise ValueError('Ismétlődő növény.')
    if require_complete or catalog_only:
        optimize_photos([r for r in records if not r['image'].startswith('assets/catalog/')])
    target=ROOT/'js'/'plant-catalog.js'
    write_module(target,'// A Tanuló növénytára.\nexport const IMPORTED_PLANTS = '+json.dumps(records,ensure_ascii=False,indent=2)+';\n')
    write_module(ROOT/'js'/'plant-photo-cache.js','const CATALOG_PHOTOS = '+json.dumps([r[field] for r in records for field in ('image','thumbnail') if r.get(field)],ensure_ascii=False)+';\n')
    print(f'{len(records)} helyi növényadatlap előkészítve.')
    return records


if __name__=='__main__':publish()
