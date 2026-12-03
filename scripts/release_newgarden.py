"""Egy elkészült Tanuló-adatcsomag ellenőrzött commitja és pusholása.

Kizárólag tiszta, az origin/main ággal egyező Tanuló-munkapéldányban fut.
Más fejlesztés fájljait nem vonja be a commitba. Nem kezel adatbázis-kulcsot.
"""
import json
import os
from pathlib import Path
import re
import subprocess
import sys
from publish_newgarden import ROOT, publish, read_published, latin_key

VERSION_FILES=['index.html','js/app.js','js/learning.js','js/lessons.js','js/plants.js',
               'js/tasks.js','sw.js','package.json','tests/domain.test.mjs']
OUTPUT_FILES=['js/newgarden-data.js','js/newgarden-cache.js','supabase/newgarden-cards.sql',
              'supabase/setup.sql','supabase/mixed-tasks.sql','data/newgarden-source-facts.json']


def run(args,timeout=120):
    environment={**os.environ,'GIT_TERMINAL_PROMPT':'0','GCM_INTERACTIVE':'Never'}
    result=subprocess.run(args,cwd=ROOT,env=environment,capture_output=True,encoding='utf-8',timeout=timeout)
    if result.returncode:
        raise RuntimeError('Sikertelen parancs: '+args[0]+' '+args[1]+'\n'+result.stderr[-1500:])
    return result.stdout


def safe_generated_path(path):
    return path=='data/newgarden-source-facts.json' or bool(re.fullmatch(r'assets/newgarden/ng-[0-9a-f]{16}\.(?:jpg|jpeg|png|webp)',path))


def preflight():
    remote=run(['git','remote','get-url','origin']).strip().lower().removesuffix('.git')
    if remote!='https://github.com/agnesgeller/tanulo':raise RuntimeError('Ez nem a Tanuló repository.')
    if run(['git','branch','--show-current']).strip()!='main':raise RuntimeError('A Tanuló main ága szükséges.')
    changes=run(['git','status','--porcelain=v1','-z','--untracked-files=all'])
    paths=[entry[3:] for entry in changes.split('\0') if entry]
    if any(not safe_generated_path(p) for p in paths):
        raise RuntimeError('Más fejlesztési módosítás van a Tanulóban; az automatikus feltöltés megállt.')
    run(['git','fetch','origin','main'])
    if run(['git','rev-list','--left-right','--count','HEAD...origin/main']).split()!=['0','0']:
        raise RuntimeError('A helyi és távoli main eltér; kézi ellenőrzés szükséges.')


def release():
    before=len(read_published())
    document=json.loads((ROOT/'data'/'newgarden-source-facts.json').read_text(encoding='utf-8'))
    known={latin_key(r['latin']) for r in read_published()}
    fresh=[p for p in document['plants'] if p.get('image') and p.get('facts') and latin_key(p['latin']) not in known]
    if not fresh:return False
    preflight()
    original={path:(ROOT/path).read_text(encoding='utf-8') for path in VERSION_FILES}
    records=publish()
    if len(records)<=before:return False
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
    files=list(expected)+[r['image'] for r in records]
    for offset in range(0,len(files),100):
        run(['git','add','--',*files[offset:offset+100]])
    run(['git','diff','--cached','--check'])
    run(['git','commit','-m',f'Tanuló: New Garden-növénytár bővítése ({len(records)} feldolgozott adatlap)'])
    run(['git','push','origin','main'])
    print(json.dumps({'publishedNewGardenPlants':len(records),'added':len(records)-before,'version':new},ensure_ascii=False),flush=True)
    return True


if __name__=='__main__':release()
