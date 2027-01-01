# Descarga los avisos de AEMET y los resume en avisos.json. La clave llega por AEMET_KEY.
import io, json, os, sys, tarfile, time, urllib.parse, urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timezone

API = 'https://opendata.aemet.es/opendata/api/avisos_cap/ultimoelaborado/area/esp'
NS = '{urn:oasis:names:tc:emergency:cap:1.2}'


def bajar(url):
    for intento in range(3):
        try:
            with urllib.request.urlopen(url, timeout=60) as r:
                return r.read()
        except Exception as e:
            # Sin la URL en el mensaje: lleva la clave
            print(f'Intento {intento + 1} fallido: {type(e).__name__} {getattr(e, "code", "")}', file=sys.stderr)
            time.sleep(20)
    sys.exit('AEMET no responde')


def resumir(paquete):
    avisos = {}
    with tarfile.open(fileobj=io.BytesIO(paquete)) as tar:
        for f in tar.getmembers():
            if not f.isfile():
                continue
            for info in ET.fromstring(tar.extractfile(f).read()).iter(NS + 'info'):
                dato = lambda n: info.findtext(NS + n, '')
                if not dato('language').startswith('es') or dato('severity') == 'Minor':
                    continue
                poligonos = []
                for p in info.iter(NS + 'polygon'):
                    # AEMET da "lat,lon"; la web usa [lon, lat]
                    poligonos.append([[float(v) for v in q.split(',')][::-1] for q in (p.text or '').split()])
                aviso = {'titulo': dato('headline'), 'desde': (dato('onset') or dato('effective'))[:10],
                         'hasta': dato('expires')[:10], 'poligonos': poligonos}
                avisos[json.dumps(aviso)] = aviso
    return list(avisos.values())


def main():
    clave = os.environ.get('AEMET_KEY', '').strip()
    if not clave:
        sys.exit('Falta el secreto AEMET_KEY en Settings > Secrets and variables > Actions')
    respuesta = json.loads(bajar(API + '?api_key=' + urllib.parse.quote(clave)).decode('latin-1'))
    if 'datos' not in respuesta:
        sys.exit('AEMET: ' + str(respuesta.get('descripcion', 'sin datos')))
    avisos = resumir(bajar(respuesta['datos']))
    salida = {'actualizado': datetime.now(timezone.utc).isoformat(timespec='seconds'), 'avisos': avisos}
    with open('avisos.json', 'w', encoding='utf-8') as f:
        json.dump(salida, f, ensure_ascii=False, separators=(',', ':'))
    print(len(avisos), 'avisos')


if __name__ == '__main__':
    main()
