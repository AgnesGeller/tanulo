"""Ellenőrzött, képpel rendelkező New Garden-forrásadatok helyi appmodullá alakítása."""
import json
from pathlib import Path
import re

ROOT=Path(__file__).resolve().parents[1]


def plant_record(source):
    if not source.get('facts') or not source.get('name') or not source.get('latin'):
        raise ValueError('Hiányos növényadat.')
    image=source.get('image','')
    path=(ROOT/image).resolve()
    if not image.startswith('assets/newgarden/') or not path.is_relative_to(ROOT/'assets'/'newgarden') or not path.is_file():
        raise ValueError('Hiányzó vagy nem helyi növényfotó.')
    facts=source['facts']
    values={f['label']:f['value'] for f in facts}
    # Saját, a forrás jellemzőtáblájából összeállított tényszerű szöveg.
    lines=[f"{f['label']}: {f['value']}." for f in facts]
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
    return {'id':source['id'],'name':source['name'],'latin':source['latin'],
            'aliases':[source['name']],'category':'Növényismeret','image':image,
            'facts':facts,'description':notes.get('description',lines),'light':light,'water':values.get('Vízigény',''),
            'size':values.get('Várható magasság',''),'bloom':values.get('Virágzási idő',''),
            'care':notes.get('care',' '.join(lines)),'health':'','clue':notes.get('clue',' · '.join(lines[:3])),
            'gap':gap,'source':'newgarden'}


if __name__=='__main__':
    document=json.loads((ROOT/'data'/'newgarden-source-facts.json').read_text(encoding='utf-8'))
    records=[plant_record(p) for p in document['plants']]
    if not records:raise ValueError('Nincs publikálható növény.')
    if len({r['id'] for r in records})!=len(records):raise ValueError('Ismétlődő növény.')
    target=ROOT/'js'/'newgarden-data.js'
    target.write_text('// Helyi New Garden-növényadatok. Nincs külső hálózati függőség.\nexport const NEW_GARDEN_PLANTS = '+json.dumps(records,ensure_ascii=False,indent=2)+';\n',encoding='utf-8')
    (ROOT/'js'/'newgarden-cache.js').write_text('const NEW_GARDEN_FILES = '+json.dumps([r['image'] for r in records],ensure_ascii=False)+';\n',encoding='utf-8')
    print(f'{len(records)} helyi képes növény előkészítve.')
