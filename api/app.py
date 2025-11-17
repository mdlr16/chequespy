# ruta cheques/api/app.py
from flask import Flask, request, jsonify, send_from_directory
from flask_cors import CORS
import json
import os
import sys
import shutil
import webbrowser
import win32print
import mysql.connector
from datetime import datetime
from printer_format import printer_format  # Importa el blueprint para el formato de impresión
import logging
from printer_format import CheckFormatter
from babel.dates import format_date
from num2words import num2words  # Para convertir el monto a texto


logging.basicConfig(level=logging.INFO)


def resource_path(relative_path):
    """
    Devuelve la ruta absoluta al recurso, ya sea durante el desarrollo
    o cuando está empaquetado con PyInstaller.
    """
    base_path = getattr(sys, '_MEIPASS', os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    return os.path.join(base_path, relative_path)

# -------------------- Configuración de archivos --------------------

# Directorio donde están las plantillas de config empaquetadas
CONFIG_TEMPLATE_DIR = resource_path(os.path.join('api', 'config'))

# Determinar un directorio de escritura para los JSON de configuración:

if getattr(sys, 'frozen', False):
    # Si estamos en un ejecutable, usar una carpeta en el perfil del usuario (escribible)
    # En Windows LOCALAPPDATA suele ser algo como C:\Users\<usuario>\AppData\Local
    base_config = os.environ.get('LOCALAPPDATA') or os.path.expanduser('~')
    CONFIG_DIR = os.path.join(base_config, 'cheques')
    logging.info(f"CONFIG_DIR = {CONFIG_DIR}")
else:
    # En desarrollo, usar api/config dentro del proyecto
    CONFIG_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'config')


    logging.info(f"CONFIG_DIR = {CONFIG_DIR}")


# Crear la carpeta de configuración si no existe
os.makedirs(CONFIG_DIR, exist_ok=True)




# Copiar los archivos de plantilla la primera vez
for filename in ('printer.json', 'database.json'):
    dest = os.path.join(CONFIG_DIR, filename)
    if not os.path.exists(dest):
        src = os.path.join(CONFIG_TEMPLATE_DIR, filename)
        try:
            shutil.copyfile(src, dest)
        except Exception:
            # Si no existe plantilla (p. ej. en modo desarrollo), crea un JSON vacío
            with open(dest, 'w') as f:
                json.dump({}, f)

# Rutas que usará la aplicación para leer/escribir
PRINTER_CONFIG_PATH = os.path.join(CONFIG_DIR, 'printer.json')
DB_CONFIG_PATH      = os.path.join(CONFIG_DIR, 'database.json')

# Ruta del frontend compilado
FRONTEND_DIST = resource_path(os.path.join('frontend', 'dist'))

logging.info(f"Sirviendo el frontend desde: {FRONTEND_DIST}")

# -------------------- Inicialización de Flask --------------------

# Crear la aplicación Flask e indicar la carpeta de archivos estáticos
app = Flask(
    __name__,
    static_folder=FRONTEND_DIST,
    static_url_path=''
)

# Configuración CORS para toda la app
CORS(app, 
    resources={
        r"/*": {
            "origins": "*",
            "methods": ["GET", "POST", "OPTIONS"],
            "allow_headers": ["Content-Type"],
            "supports_credentials": True
        }
    })

# Registrar blueprint antes del middleware
app.register_blueprint(printer_format)

# Middleware para añadir cabeceras CORS
@app.after_request
def after_request(response):
    origin = request.headers.get('Origin')
    if origin:
        response.headers.set('Access-Control-Allow-Origin', origin)
    response.headers.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
    response.headers.set('Access-Control-Allow-Headers', 'Content-Type')
    response.headers.set('Access-Control-Allow-Credentials', 'true')
    return response

# -------------------- Lógica de base de datos --------------------

class DatabaseConnection:
    def __init__(self):
        # Cargar configuración de base de datos
        with open(DB_CONFIG_PATH, 'r') as f:
            self.config = json.load(f)
    
    def connect(self):
        # Conectar a la base de datos
        return mysql.connector.connect(**self.config)

    def update_check_status(self, rowid):
        query = """
        UPDATE llx_cheques_print 
        SET estado = 'IMPRESO' 
        WHERE rowid = %s
        """
        try:
            connection = self.connect()
            cursor = connection.cursor()
            cursor.execute(query, (rowid,))
            connection.commit()
            cursor.close()
            connection.close()
            return True
        except Exception as e:
            logging.error(f"Error actualizando estado del cheque: {e}")
            return False
            
    def get_pending_checks(self):
        # Consultar los cheques pendientes con sus pólizas
        query = """
      SELECT 
      c.rowid,
    c.numero_cheque,
    c.monto,
    c.beneficiario_nombre,
    c.fecha,
    c.estado,
    CONCAT(c.beneficiario_nombre,' / ' , c.concepto) AS number, 
    CONCAT(b.label, ' - ', b.number) as label,
    ct.codagr AS poliza_codigo,
    pd.descripcion AS poliza_descripcion,
    pd.debe AS poliza_debe,
    pd.haber AS poliza_haber
FROM llx_cheques_print c
JOIN llx_bank_account b ON c.fk_bank_account = b.rowid
LEFT JOIN llx_cheque_polizas p ON p.ref = c.numero_cheque
LEFT JOIN llx_cheque_polizas_det pd ON pd.fk_poliza = p.rowid
LEFT JOIN llx_contab_cat_ctas ct ON ct.rowid = pd.cuenta
WHERE c.estado = 'PENDIENTE'
ORDER BY c.numero_cheque, pd.rowid;
        """
        try:
            connection = self.connect()
            cursor = connection.cursor(dictionary=True)
            cursor.execute(query)
            checks = cursor.fetchall()
            
            # Reorganizar los resultados para agrupar las líneas de póliza por cheque
            formatted_checks = {}
            for row in checks:
                check_num = row['numero_cheque']
                if check_num not in formatted_checks:
                    # Crear entrada base del cheque
                    formatted_checks[check_num] = {
                        'rowid': row['rowid'],  # Agregamos el rowid
                        'numero_cheque': row['numero_cheque'],
                        'monto': row['monto'],
                        'beneficiario_nombre': row['beneficiario_nombre'],
                        'fecha': row['fecha'],
                        'estado': row['estado'],
                        'number': row['number'],
                        'label': row['label'],
                        'poliza_lines': []
                    }
                
                # Agregar línea de póliza si existe
                if row['poliza_codigo']:
                    formatted_checks[check_num]['poliza_lines'].append({
                        'codigo': row['poliza_codigo'],
                        'descripcion': row['poliza_descripcion'],
                        'debe': row['poliza_debe'],
                        'haber': row['poliza_haber']
                    })
            
            # Convertir el diccionario a lista
            result = list(formatted_checks.values())
            
            cursor.close()
            connection.close()
            return result
        except Exception as e:
            logging.error(f"Error al obtener los cheques: {e}")
            raise

# -------------------- Rutas de API --------------------

@app.route('/api/checks', methods=['GET'])
def get_checks():
    try:
        db = DatabaseConnection()
        checks = db.get_pending_checks()
        return jsonify(checks)
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/print', methods=['POST'])
@app.route('/api/print', methods=['POST'])
def print_checks_endpoint():
    try:
        checks_data = request.json.get('checks', [])
        result = print_checks(checks_data)
        
        if result["success"]:
            db = DatabaseConnection()
            # Actualizar estado de los cheques usando rowid
            for check in checks_data:
                db.update_check_status(check['rowid'])
            
            # Obtener lista actualizada de cheques
            updated_checks = db.get_pending_checks()
            return jsonify({
                "success": True, 
                "message": "Cheques impresos correctamente",
                "updated_checks": updated_checks
            })
        
        return jsonify(result)
    except Exception as e:
        logging.error(f"Error en el endpoint de impresión de cheques: {e}")
        return jsonify({"success": False, "error": str(e)}), 500

# -------------------- Funciones de impresión --------------------

def print_checks(checks):
    """Función para imprimir una lista de cheques."""
    try:
        formatter = CheckFormatter()
        
        # Crear un solo trabajo de impresión para todos los cheques
        printer_name = formatter.printer_config.get("printer_name")
        hprinter = win32print.OpenPrinter(printer_name)
        
        try:
            hJob = win32print.StartDocPrinter(hprinter, 1, ("Impresión de Cheques", None, "RAW"))
            win32print.StartPagePrinter(hprinter)
            
            for i, check in enumerate(checks):
                logging.debug(f"Preparando el cheque Número {check['numero_cheque']}")
                
                formatted_check = map_check_fields(check)
                formatted_text = formatter.format_check(formatted_check)
                
                # Convertir el texto a bytes con CR+LF para control preciso del avance
                text_to_print = formatted_text.replace('\n', '\r\n')
                win32print.WritePrinter(hprinter, text_to_print.encode('ascii', errors='replace'))
                
                # Si no es el último cheque, agregar solo un CR+LF
                if i < len(checks) - 1:
                    win32print.WritePrinter(hprinter, b'\r\n')
            
            win32print.EndPagePrinter(hprinter)
            win32print.EndDocPrinter(hprinter)
            
        finally:
            win32print.ClosePrinter(hprinter)
        
        return {"success": True, "message": "Todos los cheques fueron impresos correctamente"}
    except Exception as e:
        logging.error(f"Error en la impresión de cheques: {e}")
        return {"success": False, "error": str(e)}

# Mapeo de campos
def map_check_fields(check):
    logging.debug(f"Procesando cheque: {check}")
    
    # Obtener y formatear el monto
    amount = check.get("monto", 0.00)
    amountx = float(amount)
    formatted_amount = f"{amountx:,.2f}"

    # Separar la parte entera y los decimales
    integer_part = int(amount)
    decimal_part = int(round((amount - integer_part) * 100))

    # Convertir la parte entera y la parte decimal a texto en español
    integer_text = num2words(integer_part, lang="es").upper()
    decimal_text = num2words(decimal_part, lang="es").upper()

    # Combinar para obtener el formato completo
    amount_text = f"{integer_text} QUETZALES CON {decimal_text} CENTAVOS"

    # Formato de fecha
    date_raw = check.get("fecha")
    if date_raw:
        try:
            date_object = datetime.strptime(date_raw, "%a, %d %b %Y %H:%M:%S %Z")
            formatted_date = format_date(date_object, format="long", locale="es_ES")
            formatted_date = f"Guatemala {formatted_date}"
        except ValueError:
            formatted_date = date_raw
    else:
        formatted_date = "Fecha no disponible"

    # Mapear las líneas de la póliza
    poliza_data = {}
    for i, line in enumerate(check.get('poliza_lines', []), 1):
        logging.debug(f"Procesando línea de póliza {i}: {line}")
        try:
            # Convertir los valores científicos a números decimales
            debe = float(line['debe'])
            haber = float(line['haber'])
            
            poliza_data.update({
                f'poliza_cuenta{i}': str(line['codigo']).strip(),
                f'poliza_desc{i}': str(line['descripcion']).strip(),
                f'poliza_debe{i}': f"{debe:.2f}",
                f'poliza_haber{i}': f"{haber:.2f}"
            })
        except Exception as e:
            logging.error(f"Error procesando línea de póliza {i}: {e}")

    # Crear el diccionario final
    result = {
        "amount": formatted_amount,
        "amount_text": amount_text,
        "payee": check.get("beneficiario_nombre"),
        "date": formatted_date,
        "account_number": check.get("number"),
        **poliza_data
    }

    logging.debug(f"Datos mapeados finales: {result}")
    return result

# Segunda versión de print_checks (se deja por compatibilidad con tu código original)
def print_checks(checks):
    try:
        formatter = CheckFormatter()
        printer_name = formatter.printer_config.get("printer_name")
        
        hprinter = win32print.OpenPrinter(printer_name)
        
        try:
            hJob = win32print.StartDocPrinter(hprinter, 1, ("Impresión de Cheques", None, "RAW"))
            win32print.StartPagePrinter(hprinter)
            
            # Inicializar la impresora
            init_sequence = (
                b'\x1b\x40'  # ESC @ - Inicializar impresora
                b'\x0F'      # SI - Activar modo condensado (15 cpi)
            )
            win32print.WritePrinter(hprinter, init_sequence)
            
            for i, check in enumerate(checks):
                formatted_check = map_check_fields(check)
                formatted_text = formatter.format_check(formatted_check)
                
                # Imprimir el cheque
                win32print.WritePrinter(hprinter, formatted_text.encode('ascii', errors='replace'))
                
                if i < len(checks) - 1:
                    win32print.WritePrinter(hprinter, b'\r\n')
            
            # Restaurar modo normal al finalizar
            win32print.WritePrinter(hprinter, b'\x12')  # DC2 - Desactivar modo condensado
            
            win32print.EndPagePrinter(hprinter)
            win32print.EndDocPrinter(hprinter)
            
        finally:
            win32print.ClosePrinter(hprinter)
        
        return {"success": True, "message": "Se imprimieron todos los cheques correctamente"}
    except Exception as e:
        logging.error(f"Error en la impresión de cheques: {e}")
        return {"success": False, "error": str(e)}

# -------------------- Endpoints de configuración --------------------

@app.route('/api/printer/test', methods=['POST'])
def test_printer():
    try:
        printer_name = win32print.GetDefaultPrinter()
        return jsonify({
            'success': True,
            'printer': printer_name
        })
    except Exception as e:
        return jsonify({'error': str(e)}), 500

def save_config(file_path, config_data):
    """Función auxiliar para guardar configuración en un archivo JSON."""
    os.makedirs(os.path.dirname(file_path), exist_ok=True)
    with open(file_path, 'w') as f:
        json.dump(config_data, f, indent=2)

@app.route('/api/config/printer', methods=['POST'])
def save_printer_config():
    try:
        # Recibe la configuración de impresora desde el frontend
        printer_config = request.json
        save_config(PRINTER_CONFIG_PATH, printer_config)
        return jsonify({"success": True, "message": "Configuración de impresora guardada correctamente"})
    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 500

@app.route('/api/config/database', methods=['POST'])
def save_db_config():
    try:
        # Recibe la configuración de base de datos desde el frontend
        db_config = request.json
        save_config(DB_CONFIG_PATH, db_config)
        return jsonify({"success": True, "message": "Configuración de base de datos guardada correctamente"})
    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 500

@app.route('/api/config/load-printer', methods=['GET'])
def load_printer_config():
    try:
        # Carga la configuración de impresora si el archivo existe
        if os.path.exists(PRINTER_CONFIG_PATH):
            with open(PRINTER_CONFIG_PATH, 'r') as f:
                printer_config = json.load(f)
            return jsonify({"success": True, "config": printer_config})
        else:
            return jsonify({"success": False, "error": "Archivo de configuración de impresora no encontrado"}), 404
    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 500

@app.route('/api/config/load-database', methods=['GET'])
def load_db_config():
    try:
        # Carga la configuración de base de datos si el archivo existe
        if os.path.exists(DB_CONFIG_PATH):
            with open(DB_CONFIG_PATH, 'r') as f:
                db_config = json.load(f)
            return jsonify({"success": True, "config": db_config})
        else:
            return jsonify({"success": False, "error": "Archivo de configuración de base de datos no encontrado"}), 404
    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 500

# Middleware opcional para manejar solicitudes OPTIONS y facilitar CORS
@app.before_request
def handle_options_requests():
    if request.method == 'OPTIONS':
        response = jsonify(success=True)
        response.headers.add("Access-Control-Allow-Origin", "http://localhost:5173")
        response.headers.add("Access-Control-Allow-Methods", "GET,POST,OPTIONS")
        response.headers.add("Access-Control-Allow-Headers", "Content-Type")
        return response, 200

# Ruta para servir el frontend compilado
@app.route('/', defaults={'path': ''})
@app.route('/<path:path>')
def serve_frontend(path):
    """
    Devuelve archivos estáticos si existen o index.html en caso contrario.
    Esto permite que React maneje sus propias rutas.
    """
    file_path = os.path.join(app.static_folder, path)
    if path != '' and os.path.exists(file_path):
        return send_from_directory(app.static_folder, path)
    return send_from_directory(app.static_folder, 'index.html')

# -------------------- Ejecución --------------------

if __name__ == '__main__':
    # Abrir automáticamente el navegador al iniciar
    webbrowser.open('http://localhost:5000')
    app.run(debug=True, port=5000)
