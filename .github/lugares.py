"""Guarda pueblos, refugios, campings y fuentes de España en trozos de 1x1 grados.

Lee el GeoJSON por líneas que saca osmium y escribe lugares/{lat}_{lon}.json,
con el mismo formato que devuelve Overpass para que la app lo use igual.
"""
import json
import math
import os
import sys
import time

CAMPOS = ('tourism', 'amenity', 'shelter_type', 'place', 'natural', 'drinking_water',
          'name', 'operator', 'phone', 'contact:phone')


def interesa(t):
    return (t.get('tourism') in ('alpine_hut', 'wilderness_hut', 'camp_site')
            or (t.get('amenity') == 'shelter' and t.get('shelter_type') != 'public_transport')
            or t.get('amenity') == 'drinking_water'
            or (t.get('natural') == 'spring' and t.get('drinking_water') == 'yes')
            or t.get('place') in ('town', 'village', 'hamlet'))


def centro(g):
    if g['type'] == 'Point':
        return g['coordinates']
    puntos = []

    def bajar(c):
        if isinstance(c[0], (int, float)):
            puntos.append(c)
        else:
            for x in c:
                bajar(x)
    bajar(g['coordinates'])
    lons, lats = [p[0] for p in puntos], [p[1] for p in puntos]
    return [(min(lons) + max(lons)) / 2, (min(lats) + max(lats)) / 2]


def main(entradas, salida):
    trozos, vistos = {}, set()
    for entrada in entradas:
        with open(entrada, encoding='utf-8') as f:
            for linea in f:
                linea = linea.strip('\x1e\n ')
                if not linea:
                    continue
                x = json.loads(linea)
                t = x.get('properties') or {}
                if not interesa(t):
                    continue
                lon, lat = centro(x['geometry'])
                tags = {k: t[k][:80] for k in CAMPOS if t.get(k)}
                clave = (round(lat, 4), round(lon, 4), tags.get('name'), tags.get('amenity'), tags.get('tourism'))
                if clave in vistos:
                    continue
                vistos.add(clave)
                trozo = f'{math.floor(lat)}_{math.floor(lon)}'
                trozos.setdefault(trozo, []).append({'lat': round(lat, 5), 'lon': round(lon, 5), 'tags': tags})
    # Si la descarga viniera rota, mejor fallar y conservar los datos anteriores
    minimo = int(os.environ.get('MINIMO', '20000'))
    if len(vistos) < minimo:
        sys.exit(f'Solo hay {len(vistos)} sitios; se esperaban al menos {minimo}. No se publica.')
    os.makedirs(salida, exist_ok=True)
    for nombre, lista in trozos.items():
        with open(os.path.join(salida, nombre + '.json'), 'w', encoding='utf-8') as f:
            json.dump(lista, f, ensure_ascii=False, separators=(',', ':'))
    with open(os.path.join(salida, 'indice.json'), 'w', encoding='utf-8') as f:
        json.dump({'fecha': time.strftime('%Y-%m-%d'), 'total': len(vistos), 'trozos': sorted(trozos)}, f)
    print(len(vistos), 'sitios en', len(trozos), 'trozos')


if __name__ == '__main__':
    main(sys.argv[1:-1], sys.argv[-1])
