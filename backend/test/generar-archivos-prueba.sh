#!/usr/bin/env bash
# Crea los archivos que necesitas para probar SAGI a mano: documentos PDF, fotos y archivos INVÁLIDOS
# (para comprobar que el sistema los rechaza). No hay datos reales: son archivos mínimos pero con el
# formato correcto, que es lo que SAGI valida (el contenido real, no la extensión).
#   bash backend/test/generar-archivos-prueba.sh [carpeta]     (por defecto: ~/Desktop/archivos-prueba)
set -euo pipefail
DESTINO="${1:-$HOME/Desktop/archivos-prueba}"
mkdir -p "$DESTINO"
python3 - "$DESTINO" <<'PY'
import base64, os, struct, sys, zlib

carpeta = sys.argv[1]
def escribe(nombre, datos):
    with open(os.path.join(carpeta, nombre), 'wb') as f:
        f.write(datos)

def pdf(titulo):
    return f'%PDF-1.4\n1 0 obj<< /Title ({titulo}) >>endobj\ntrailer<<>>\n%%EOF\n'.encode()

def png(r, g, b, lado=240):
    """PNG sólido de lado×lado, para que la foto se vea de un color distinto en la pantalla."""
    fila = b'\x00' + bytes([r, g, b]) * lado
    datos = zlib.compress(fila * lado)
    def trozo(tipo, d):
        c = struct.pack('>I', zlib.crc32(tipo + d) & 0xffffffff)
        return struct.pack('>I', len(d)) + tipo + d + c
    return (b'\x89PNG\r\n\x1a\n' + trozo(b'IHDR', struct.pack('>IIBBBBB', lado, lado, 8, 2, 0, 0, 0))
            + trozo(b'IDAT', datos) + trozo(b'IEND', b''))

# Documentos de la propiedad (los pide el Área Legal) y del expediente de la operación
for n in ['escritura', 'predial', 'libertad-de-gravamen', 'contrato', 'identificacion']:
    escribe(f'{n}.pdf', pdf(n))
# Documentos del cliente que renta u oferta
for n in ['identificacion-cliente', 'comprobante-ingresos', 'referencia', 'aval']:
    escribe(f'{n}.pdf', pdf(n))
# Fotos válidas, de colores distintos
for i, (r, g, b) in enumerate([(200, 80, 60), (60, 140, 200), (80, 170, 90), (230, 190, 60)], 1):
    escribe(f'foto{i}.png', png(r, g, b))
# Inválidos
escribe('falso.pdf', b'Esto es un texto, no un PDF.')                     # se hace pasar por PDF
escribe('ejecutable-disfrazado.pdf', b'MZ\x90\x00 programa ejecutable')   # firma de .exe con extensión .pdf
escribe('foto-demasiado-grande.png', b'\x89PNG\r\n\x1a\n' + b'\0' * (6 * 1024 * 1024))     # > 5 MB
escribe('documento-demasiado-grande.pdf', b'%PDF-1.4\n' + b'\0' * (11 * 1024 * 1024))      # > 10 MB
PY
echo "Archivos creados en: $DESTINO"
ls -1 "$DESTINO"
