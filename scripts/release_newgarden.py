"""Egy elkészült Tanuló-adatcsomag ellenőrzött commitja és pusholása.

Kizárólag tiszta, az origin/main ággal egyező Tanuló-munkapéldányban fut.
Más fejlesztés fájljait nem vonja be a commitba. Nem kezel adatbázis-kulcsot.
"""
from importlib import reload
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import publish_newgarden as publisher
from publish_newgarden import ROOT, publish, read_published, latin_key

VERSION_FILES=['index.html','js/app.js','js/learning.js','js/lessons.js','js/plants.js',
               'js/tasks.js','sw.js','package.json','tests/domain.test.mjs']
FINAL_IMPORT_FILES=['scripts/collect_newgarden.py','scripts/release_newgarden.py','scripts/publish_newgarden.py','index.html','js/app.js','js/plants.js','js/lessons.js','sw.js','tests/domain.test.mjs','js/newgarden-data.js','js/newgarden-cache.js','docs/plant-photo-credits.md']
OUTPUT_FILES=['js/plant-catalog.js','js/plant-photo-cache.js','supabase/newgarden-cards.sql',
              'supabase/setup.sql','supabase/mixed-tasks.sql','data/newgarden-source-facts.json']


def run(args,timeout=120):
    environment={**os.environ,'GIT_TERMINAL_PROMPT':'0','GCM_INTERACTIVE':'Never'}
    result=subprocess.run(args,cwd=ROOT,env=environment,capture_output=True,encoding='utf-8',timeout=timeout)
    if result.returncode:
        raise RuntimeError('Sikertelen parancs: '+args[0]+' '+args[1]+'\n'+result.stderr[-1500:])
    return result.stdout


def safe_generated_path(path):
    return path=='data/newgarden-source-facts.json' or bool(re.fullmatch(r'assets/(?:newgarden|catalog)/ng-[0-9a-f]{16}(?:-thumb|-zoom)?\.(?:jpg|jpeg|png|webp)',path))


def preflight(allowed_edits=()):
    remote=run(['git','remote','get-url','origin']).strip().lower().removesuffix('.git')
    if remote!='https://github.com/agnesgeller/tanulo':raise RuntimeError('Ez nem a Tanuló repository.')
    if run(['git','branch','--show-current']).strip()!='main':raise RuntimeError('A Tanuló main ága szükséges.')
    changes=run(['git','status','--porcelain=v1','-z','--untracked-files=all'])
    entries=[entry for entry in changes.split('\0') if entry]
    if any(entry[0] not in (' ','?') for entry in entries):
        raise RuntimeError('A Git indexben már vannak előkészített módosítások.')
    paths=[entry[3:] for entry in entries]
    if any(not safe_generated_path(p) and p not in allowed_edits for p in paths):
        raise RuntimeError('Más fejlesztési módosítás van a Tanulóban; az automatikus feltöltés megállt.')
    run(['git','fetch','origin','main'])
    if run(['git','rev-list','--left-right','--count','HEAD...origin/main']).split()!=['0','0']:
        raise RuntimeError('A helyi és távoli main eltér; kézi ellenőrzés szükséges.')


def validate_complete(document, include_tasks=True):
    status=document.get('status',{})
    plants=document['plants']
    requested=1526
    # A futás közben bővült fotópótlások a gyűjtő zárásakor is érvényesek.
    if not hasattr(publisher,'omit_photo'):
        reload(publisher)
    names_with_facts={plant['latin'] for plant in plants if publisher.can_list_plant(plant)}
    photo_issues={'Nincs növényfotó.','A forrás képe nem érhető el.','A forrás képe nem olvasható.'}
    missing=status.get('missing',[])
    uncovered=[issue for issue in missing
               if issue.get('reason') not in photo_issues or issue.get('latin') not in names_with_facts]
    finished=status.get('complete') or (status.get('stage')=='review' and bool(missing))
    if not finished or uncovered or len(plants)!=requested:
        raise RuntimeError(f'A teljes kínálat még hiányos: {len(plants)} / {requested} adatlap.')
    records=[publisher.plant_record(plant,include_task=include_tasks) for plant in plants]
    if len({r['id'] for r in records})!=requested:
        raise RuntimeError('A katalógus ismétlődő növényeket tartalmaz. Feltöltés előtt tisztázni kell a duplikátumokat.')


def release(require_complete=False):
    before=len(read_published())
    document=json.loads((ROOT/'data'/'newgarden-source-facts.json').read_text(encoding='utf-8'))
    if require_complete:validate_complete(document)
    known={latin_key(r['latin']) for r in read_published()}
    fresh=[p for p in document['plants'] if p.get('image') and p.get('facts') and latin_key(p['latin']) not in known]
    if not fresh and not require_complete:return False
    import_files=FINAL_IMPORT_FILES if require_complete else []
    preflight([*import_files,'js/plant-catalog.js','js/plant-photo-cache.js'] if require_complete else import_files)
    original={path:(ROOT/path).read_text(encoding='utf-8') for path in VERSION_FILES}
    records=publish(require_complete=require_complete)
    if len(records)<=before and not require_complete:return False
    old=json.loads(original['package.json'])['version']
    parts=old.split('.')
    if len(parts)!=3 or not all(p.isdigit() for p in parts):raise RuntimeError('Ismeretlen verziószám.')
    new='.'.join(parts[:2]+[str(int(parts[2])+1)])
    expected={}
    for path,content in original.items():
        if (ROOT/path).read_text(encoding='utf-8')!=content:raise RuntimeError('Közben szerkesztett fájl: '+path)
        expected[path]=content.replace(old,new)
        (ROOT/path).write_text(expected[path],encoding='utf-8')
    run(['node','scripts/sync_newgarden.mjs'])
    for path in OUTPUT_FILES:expected[path]=(ROOT/path).read_text(encoding='utf-8')
    run(['npm.cmd' if os.name=='nt' else 'npm','test'],timeout=300)
    run([sys.executable,'-m','unittest','discover','-s','tests','-p','test_newgarden_import.py'])
    for path,content in expected.items():
        if (ROOT/path).read_text(encoding='utf-8')!=content:raise RuntimeError('Közben szerkesztett fájl: '+path)
    files=list(dict.fromkeys([*expected,*import_files,*(r[field] for r in records for field in ('image','thumbnail') if r.get(field))]))
    for offset in range(0,len(files),100):
        run(['git','add','--',*files[offset:offset+100]])
    run(['git','diff','--cached','--check'])
    run(['git','commit','-m',f'Tanuló: New Garden-növénytár bővítése ({len(records)} feldolgozott adatlap)'])
    run(['git','push','origin','main'])
    print(json.dumps({'publishedNewGardenPlants':len(records),'added':len(records)-before,'version':new},ensure_ascii=False),flush=True)
    return True


if __name__=='__main__':release()
