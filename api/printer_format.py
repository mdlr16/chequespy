#ruta cheques/api/printer_format.py
from flask import Blueprint, request, jsonify
import json
import os
import win32print
import serial  # Necesario para conexiones COM
import logging
import sys


# Configura el log para mostrar mensajes en la consola
logging.basicConfig(level=logging.DEBUG)

# Definimos el Blueprint para el formato de impresión
printer_format = Blueprint('printer_format', __name__)



class CheckFormatter:
    def __init__(self):
        # Calcular la carpeta de configuración de la misma forma que en app.py
        if getattr(sys, 'frozen', False):
            # En un ejecutable, usar %LOCALAPPDATA%\cheques (u otra ruta per-usuario)
            base_config = os.environ.get('LOCALAPPDATA') or os.path.expanduser('~')
            config_dir = os.path.join(base_config, 'cheques')
        else:
            # En desarrollo, usar api/config dentro del proyecto
            config_dir = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'config')

        # Ruta del archivo de configuración de formato y de impresora
        self.format_config_path  = os.path.join(config_dir, 'printer_format.json')
        self.printer_config_path = os.path.join(config_dir, 'printer.json')

        # Cargar formato e impresora
        self.load_format()
        self.load_printer_config()
    
    def load_format(self):
        """Cargar o crear un formato por defecto."""
        if os.path.exists(self.format_config_path):
            with open(self.format_config_path, 'r') as f:
                self.format = json.load(f)
        else:
            # Formato por defecto
            self.format = {
                "pageWidth": 80,   # Ancho estándar en columnas
                "pageHeight": 56,  # Alto para 14 cm, configurable en el editor
                "marginLeft": 2,
                "marginTop": 1,
                "positions": {
                    "amount": {"x": 20, "y": 0},
                    "amount_text": {"x": 15, "y": 1},
                    "payee": {"x": 25, "y": 2},
                    "date": {"x": 65, "y": 2},
                    "account_number": {"x": 10, "y": 3}
                }
            }
            self.save_format(self.format)

    def save_format(self, new_format):
        """Guardar la configuración actual de formato en el archivo JSON."""
        os.makedirs(os.path.dirname(self.format_config_path), exist_ok=True)
        with open(self.format_config_path, 'w') as f:
            json.dump(new_format, f, indent=2)
        self.format = new_format  # Actualiza el formato en memoria
    
    def load_printer_config(self):
        """Cargar la configuración de la impresora desde el archivo JSON."""
        if os.path.exists(self.printer_config_path):
            with open(self.printer_config_path, 'r') as f:
                self.printer_config = json.load(f)
        else:
            self.printer_config = {
                "connection_type": "USB",
                "printer_name": "Nombre de la Impresora USB",
                "port": "COM1",
                "baudrate": 9600
            }

    def format_check(self, data):
        """Crear una matriz de texto para el cheque."""
        logging.debug(f"Iniciando format_check con datos: {data}")
        
        page_width = self.format.get("pageWidth", 80)
        page_height = self.format["pageHeight"]  # Usar el valor exacto definido
        margin_left = self.format.get("marginLeft", 0)
        margin_top = self.format.get("marginTop", 0)
        
        # Crear la matriz considerando el margen superior para el primer cheque
        total_height = page_height + margin_top
        grid = [[' ' for _ in range(page_width)] for _ in range(total_height)]
        positions = self.format.get("positions", {})

        # Procesar campos fijos primero
        fixed_fields = ["amount", "amount_text", "payee", "date", "account_number"]
        for field in fixed_fields:
            if field in data and field in positions:
                pos = positions[field]
                text = str(data[field])
                x = pos['x'] + margin_left
                y = pos['y'] + margin_top  # Incluir margen superior
                for i, char in enumerate(text):
                    if y < len(grid) and (x + i) < len(grid[0]):
                        grid[y][x + i] = char

        # Procesar campos de la póliza
        if 'poliza_columns' in positions and 'poliza_start' in positions:
            poliza_fields = [k for k in data.keys() if k.startswith('poliza_')]
            logging.debug(f"Campos de póliza encontrados: {poliza_fields}")
            
            if poliza_fields:
                poliza_start_y = positions['poliza_start']['y']
                poliza_spacing = positions.get('poliza_spacing', 1)
                columns = positions['poliza_columns']

                for key in poliza_fields:
                    try:
                        field_type = ''.join(c for c in key[7:] if not c.isdigit())
                        line_num = int(''.join(c for c in key[7:] if c.isdigit()))
                        
                        if field_type in columns:
                            x = columns[field_type]['x'] + margin_left
                            y = poliza_start_y + ((line_num - 1) * poliza_spacing) + margin_top
                            text = str(data[key])
                            
                            if field_type in ['debe', 'haber']:
                                text = text.rjust(10)
                            
                            for i, char in enumerate(text):
                                if y < len(grid) and (x + i) < len(grid[0]):
                                    grid[y][x + i] = char
                    except Exception as e:
                        logging.error(f"Error procesando campo de póliza {key}: {e}")

        # Agregar asterisco en la última línea del formato (sin contar margen)
        grid[page_height + margin_top - 1][0] = '*'
        
        formatted_text = '\n'.join(''.join(row) for row in grid)
        return formatted_text.rstrip()

        def print_via_com_port(self, formatted_text):
            """Función para manejar la impresión a través del puerto COM."""
            try:
                port = self.printer_config.get("port", "COM1")
                baudrate = self.printer_config.get("baudrate", 9600)
                ser = serial.Serial(port, baudrate, timeout=1)
                ser.write(formatted_text.encode('utf-8'))
                ser.close()
                return {"success": True, "message": "Impresión realizada en el puerto COM"}
            except Exception as e:
                return {"success": False, "error": str(e)}

    def print_via_usb(self, formatted_text):
        """Función para manejar la impresión a través de USB."""
        try:
            printer_name = self.printer_config.get("printer_name")
            if not printer_name:
                raise ValueError("Nombre de la impresora USB no especificado en la configuración.")
            
            logging.debug(f"Intentando abrir la impresora: {printer_name}")
            hprinter = win32print.OpenPrinter(printer_name)
            logging.debug("Impresora abierta correctamente.")
            
            try:
                hJob = win32print.StartDocPrinter(hprinter, 1, ("Impresión de Cheque", None, "RAW"))
                logging.debug("Trabajo de impresión iniciado.")
                
                try:
                    win32print.StartPagePrinter(hprinter)
                    logging.debug("Página de impresión iniciada.")
                    
                    # Enviamos el texto como bytes, convertimos los saltos de línea a CR+LF
                    text_to_print = formatted_text.replace('\n', '\r\n')
                    win32print.WritePrinter(hprinter, text_to_print.encode('ascii', errors='replace'))
                    
                    win32print.EndPagePrinter(hprinter)
                    logging.debug("Página de impresión finalizada.")
                finally:
                    win32print.EndDocPrinter(hprinter)
                    logging.debug("Trabajo de impresión finalizado.")
            finally:
                win32print.ClosePrinter(hprinter)
                logging.debug("Impresora cerrada.")
            
            return {"success": True, "message": "Impresión enviada correctamente"}
        except Exception as e:
            logging.error(f"Error en la impresión: {e}")
            return {"success": False, "error": str(e)}


# Endpoint para probar el formato de impresión
@printer_format.route('/api/printer/test-format', methods=['POST'])
def test_format():
    try:
        formatter = CheckFormatter()
        data = request.json.get('previewText', {})
        formatted_text = formatter.format_check(data)
        
        # Seleccionar el método de impresión en función del tipo de conexión
        if formatter.printer_config.get("connection_type") == "COM":
            result = formatter.print_via_com_port(formatted_text)
        else:
            result = formatter.print_via_usb(formatted_text)
        
        return jsonify(result)
    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 500

# Endpoint para guardar el formato en el archivo JSON
@printer_format.route('/api/printer/save-format', methods=['POST'])
def save_format():
    try:
        formatter = CheckFormatter()
        new_format = request.json.get('format', {})
        formatter.save_format(new_format)
        return jsonify({"success": True, "message": "Formato guardado correctamente"})
    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 500

# Endpoint para obtener el formato actual
@printer_format.route('/api/printer/get-format', methods=['GET'])
def get_format():
    try:
        formatter = CheckFormatter()
        return jsonify({"success": True, "format": formatter.format})
    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 500

