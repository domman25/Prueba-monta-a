# Focos de calor de los últimos 2 días (satélites VIIRS, NASA FIRMS) en incendios.json. La clave llega por FIRMS_KEY.
import csv, io, json, os, sys, time, urllib.request
from datetime import datetime, timezone

API = 'https://firms.modaps.eosdis.nasa.gov/api/area/csv/'
SATELITES = ['VIIRS_SNPP_NRT', 'VIIRS_NOAA20_NRT', 'VIIRS_NOAA21_NRT']
ZONAS = ['-9.5,35.8,4.5,43.9', '-18.3,27.5,-13.3,29.5']  # península y Baleares; Canarias


def bajar(url):
    for intento in range(3):
        try:
            with urllib.request.urlopen(url, timeout=60) as r:
                return r.read().decode('utf-8', 'replace')
        except Exception as e:
            # Sin la URL en el mensaje: lleva la clave
            print(f'Intento {intento + 1} fallido: {type(e).__name__} {getattr(e, "code", "")}', file=sys.stderr)
            time.sleep(15)
    return None


def main():
    clave = os.environ.get('FIRMS_KEY', '').strip()
    if not clave:
        sys.exit('Falta el secreto FIRMS_KEY en Settings > Secrets and variables > Actions')
    focos = []
    for satelite in SATELITES:
        for zona in ZONAS:
            texto = bajar(f'{API}{clave}/{satelite}/{zona}/2')
            # Si algo falla no se publica: «sin focos» tiene que ser verdad
            if texto is None or not texto.startswith('latitude,'):
                sys.exit(f'FIRMS no responde bien ({satelite}). Revisa que la clave sea correcta.')
            for f in csv.DictReader(io.StringIO(texto)):
                if f['confidence'] == 'l':  # baja confianza
                    continue
                hora = f['acq_time'].zfill(4)
                focos.append([round(float(f['latitude']), 4), round(float(f['longitude']), 4),
                              f'{f["acq_date"]}T{hora[:2]}:{hora[2:]}Z'])
    salida = {'actualizado': datetime.now(timezone.utc).isoformat(timespec='seconds'), 'focos': focos}
    with open('incendios.json', 'w', encoding='utf-8') as f:
        json.dump(salida, f, separators=(',', ':'))
    print(len(focos), 'focos')


if __name__ == '__main__':
    main()
