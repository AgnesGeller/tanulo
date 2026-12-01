"""Ellenőrzött, képpel rendelkező New Garden-forrásadatok helyi appmodullá alakítása."""
import json
from pathlib import Path
import re

ROOT=Path(__file__).resolve().parents[1]


def latin_key(value):
    return re.sub(r'\s+',' ',value.replace('×','x')).strip().casefold()


def read_published():
    target=ROOT/'js'/'newgarden-data.js'
    if not target.exists():return []
    source=target.read_text(encoding='utf-8').split('export const NEW_GARDEN_PLANTS = ',1)[1]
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


def plant_record(source):
    if not re.fullmatch(r'ng-[0-9a-f]{16}',source.get('id','')):
        raise ValueError('Hibás növényazonosító.')
    if not source.get('facts') or not source.get('name') or not source.get('latin'):
        raise ValueError('Hiányos növényadat.')
    image=source.get('image','')
    path=(ROOT/image).resolve()
    if not image.startswith('assets/newgarden/') or not path.is_relative_to(ROOT/'assets'/'newgarden') or not path.is_file():
        raise ValueError('Hiányzó vagy nem helyi növényfotó.')
    facts=source['facts']
    if any(not isinstance(f.get('label'),str) or not isinstance(f.get('value'),str) or not f['value'].strip() for f in facts):
        raise ValueError('Hibás jellemzőadat.')
    values={f['label']:f['value'] for f in facts}
    # Saját, a forrás jellemzőtáblájából összeállított tényszerű szöveg.
    lines=[f"{f['label']}: {f['value'].rstrip('.')}." for f in facts]
    light=values.get('Fényigény','')
    foliage=values.get('Téli lombtartás','')
    if foliage.lower()=='örökzöld':
        gap=['A növény télen is megtartja lombját: ___ növény.',['örökzöld'],'örökzöld']
    elif foliage.lower()=='lombhullató':
        gap=['A növény ősszel lehullatja lombját: ___ növény.',['lombhullató'],'lombhullató']
    elif 'félárnyék' in light.lower():
        gap=['A növény számára a ___ fekvés is megfelelő.',['félárnyékos'],'félárnyékos']
    elif light.lower()=='napra':
        gap=['A növény ___ helyen érzi jól magát.',['napos'],'napos']
    else:
        f=next((f for f in facts if f['label'] in ['Várható magasság','Virágszín','Vízigény']),facts[0])
        gap=[f"A növény egyik jellemzője – {f['label'].lower()}: ___.",[f['value']],f['value']]
    notes_path=ROOT/'data'/'newgarden-notes.json'
    notes=json.loads(notes_path.read_text(encoding='utf-8')).get(source['latin'],{}) if notes_path.exists() else {}
    gap=notes.get('gap',gap)
    if not all(0<len(a)<=120 for a in gap[1]):
        raise ValueError('A válasz nem fér el a feladat válaszmezőjében.')
    return {'id':source['id'],'name':source['name'],'latin':source['latin'],
            'aliases':[source['name']],'category':'Növényismeret','image':image,
            'facts':facts,'description':notes.get('description',describe(values) or lines),'light':light,'water':values.get('Vízigény',''),
            'size':values.get('Várható magasság',''),'bloom':values.get('Virágzási idő',''),
            'care':notes.get('care',' '.join(lines)),'health':'','clue':notes.get('clue',' · '.join(lines[:3])),
            'gap':gap,'source':'newgarden'}


def publish():
    document=json.loads((ROOT/'data'/'newgarden-source-facts.json').read_text(encoding='utf-8'))
    fresh=[]
    for p in document['plants']:
        if not p.get('image') or not p.get('facts'):continue
        try:fresh.append(plant_record(p))
        except ValueError as error:print(f"Ellenőrzésre félretéve: {p.get('latin','')} – {error}")
    records=merge_records(read_published(),fresh)
    if not records:raise ValueError('Nincs publikálható növény.')
    if len({r['id'] for r in records})!=len(records):raise ValueError('Ismétlődő növény.')
    target=ROOT/'js'/'newgarden-data.js'
    target.write_text('// Helyi New Garden-növényadatok. Nincs külső hálózati függőség.\nexport const NEW_GARDEN_PLANTS = '+json.dumps(records,ensure_ascii=False,indent=2)+';\n',encoding='utf-8')
    (ROOT/'js'/'newgarden-cache.js').write_text('const NEW_GARDEN_FILES = '+json.dumps([r['image'] for r in records],ensure_ascii=False)+';\n',encoding='utf-8')
    print(f'{len(records)} helyi képes növény előkészítve.')
    return records


if __name__=='__main__':publish()
