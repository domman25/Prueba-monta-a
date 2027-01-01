# Parte de montaña (4 días) y boletín de aludes de AEMET, resumidos en montana.json. La clave llega por AEMET_KEY.
import json, os, sys, time, urllib.parse, urllib.request
from datetime import datetime, timezone

API = 'https://opendata.aemet.es/opendata/api/prediccion/especifica/'
MACIZOS = ['peu1', 'nav1', 'arn1', 'cat1', 'rio1', 'arn2', 'mad2', 'gre1', 'nev1']


def bajar(url):
    with urllib.request.urlopen(url, timeout=60) as r:
        datos = r.read()
    try:
        return datos.decode('utf-8')
    except UnicodeDecodeError:
        return datos.decode('latin-1')


def pedir(ruta, clave):
    """Devuelve el contenido (JSON o texto) o None si AEMET no lo tiene."""
    for intento in range(3):
        try:
            time.sleep(2)  # AEMET limita las peticiones por minuto
            r = json.loads(bajar(API + ruta + '?api_key=' + urllib.parse.quote(clave)))
            if r.get('estado') == 429:
                time.sleep(65)
                continue
            if 'datos' not in r:
                return None
            texto = bajar(r['datos'])
            try:
                return json.loads(texto)
            except ValueError:
                return texto.strip()
        except Exception as e:
            # Sin la URL en el mensaje: lleva la clave
            print(f'{ruta}: intento {intento + 1} fallido ({type(e).__name__} {getattr(e, "code", "")})', file=sys.stderr)
            time.sleep(65 if getattr(e, 'code', 0) == 429 else 10)
    return None


def main():
    clave = os.environ.get('AEMET_KEY', '').strip()
    if not clave:
        sys.exit('Falta el secreto AEMET_KEY')
    montana = {}
    for area in MACIZOS:
        for dia in range(4):
            x = pedir(f'monta%C3%B1a/pasada/area/{area}/dia/{dia}', clave)
            if x:
                montana.setdefault(area, {})[str(dia)] = x
    aludes = {}
    for area in ('0', '1'):
        x = pedir(f'nivologica/{area}', clave)
        if x:
            aludes[area] = x
    if not montana and not aludes:
        sys.exit('AEMET no ha devuelto ningún parte')
    salida = {'actualizado': datetime.now(timezone.utc).isoformat(timespec='seconds'), 'montana': montana, 'aludes': aludes}
    with open('montana.json', 'w', encoding='utf-8') as f:
        json.dump(salida, f, ensure_ascii=False, separators=(',', ':'))
    print(len(montana), 'macizos,', len(aludes), 'boletines de aludes')


if __name__ == '__main__':
    main()
