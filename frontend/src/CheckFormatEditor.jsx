import React, { useState, useEffect } from 'react';

const CheckFormatEditor = () => {
  const [format, setFormat] = useState({
    pageWidth: 80,
    pageHeight: 56,
    marginLeft: 2,
    marginTop: 1,
    positions: {
      account_number: { x: 10, y: 6 },
      amount: { x: 61, y: 1 },
      amount_text: { x: 9, y: 4 },
      date: { x: 10, y: 1 },
      payee: { x: 10, y: 3 },
      poliza_start: { y: 8 },
      poliza_spacing: 1,
      poliza_columns: {
        cuenta: { x: 5, align: 'left' },
        desc: { x: 15, align: 'left' },
        debe: { x: 45, align: 'right', width: 12 }, 
        haber: { x: 60, align: 'right', width: 12 }
      }
    }
  });

  const [previewText, setPreviewText] = useState({
    amount: "Q 1,234.56",
    amount_text: "UN MIL DOSCIENTOS TREINTA Y CUATRO QUETZALES CON 00/100 ",
    payee: "JUAN PÉREZ GONZÁLEZ",
    date: "GUATEMALA 10 DE OCTUBRE DE 2024",
    account_number: "POR PAGO DE PLANILLA",
    poliza_cuenta1: "015555-1",
    poliza_desc1: "Banco Industrial",
    poliza_debe1: "0.00",
    poliza_haber1: "1,234.56",
    poliza_cuenta2: "45656-022",
    poliza_desc2: "Indeminizacion",
    poliza_debe2: "1,000.00",
    poliza_haber2: "0.00",
    poliza_cuenta3: "89955-20",
    poliza_desc3: "Bonificación",
    poliza_debe3: "234.56",
    poliza_haber3: "0.00"
  });

  const calculatePolizaPosition = (field, lineNumber) => {
    const baseY = format.positions.poliza_start.y;
    const spacing = format.positions.poliza_spacing;
    const columnType = field.replace(/\d+$/, '').replace('poliza_', '');
    return {
      x: format.positions.poliza_columns[columnType].x,
      y: baseY + (spacing * (lineNumber - 1))
    };
  };

  const createGrid = () => {
    const grid = [];
    for (let y = 0; y < format.pageHeight; y++) {
      const row = [];
      for (let x = 0; x < format.pageWidth; x++) {
        row.push('.');
      }
      grid.push(row);
    }
    return grid;
  };

  const [grid, setGrid] = useState(createGrid());



  const drawText = (text, xPos, yPos, grid, align = 'left', width = 0) => {
    if (!text) return;
    
    let finalXPos = xPos;
    if (align === 'right' && width > 0) {
      // Calcular la posición inicial para alineación derecha
      finalXPos = xPos + (width - text.length);
      finalXPos = Math.max(xPos, finalXPos); // Evitar posición negativa
    }
  
    for (let i = 0; i < text.length; i++) {
      if (yPos < grid.length && (finalXPos + i) < grid[0].length) {
        grid[yPos][finalXPos + i] = text[i];
      }
    }
  };

  const updateGrid = () => {
    const newGrid = createGrid();

    // Dibujar campos fijos
    Object.entries(format.positions)
    .filter(([key]) => !key.startsWith('poliza_') && typeof format.positions[key] === 'object' && 'x' in format.positions[key])
    .forEach(([field, pos]) => {
      const text = previewText[field];
      const xPos = pos.x + format.marginLeft;
      const yPos = pos.y + format.marginTop;
      drawText(text, xPos, yPos, newGrid);
    });

    // Dibujar campos de póliza
    Object.entries(previewText)
    .filter(([key]) => key.startsWith('poliza_'))
    .forEach(([key, value]) => {
      const match = key.match(/poliza_(\w+)(\d+)/);
      if (match) {
        const [, field, lineNum] = match;
        const columnType = field;
        const columnConfig = format.positions.poliza_columns[columnType];
        const pos = calculatePolizaPosition(key, parseInt(lineNum));
        const xPos = pos.x + format.marginLeft;
        const yPos = pos.y + format.marginTop;
        
        drawText(
          value,
          xPos, 
          yPos, 
          newGrid,
          columnConfig.align || 'left',
          columnConfig.width || 0
        );
      }
    });

    setGrid(newGrid);
  };

  useEffect(() => {
    updateGrid();
  }, [format, previewText]);

  useEffect(() => {
    const loadFormat = async () => {
      try {
        const response = await fetch('http://localhost:5000/api/printer/get-format');
        const data = await response.json();
        if (data.success) {
          setFormat(data.format);
        } else {
          console.error('Error al cargar el formato:', data.error);
        }
      } catch (error) {
        console.error('Error al cargar el formato:', error);
      }
    };
    loadFormat();
  }, []);

  const handlePositionChange = (field, axis, value) => {
    setFormat(prev => ({
      ...prev,
      positions: {
        ...prev.positions,
        [field]: {
          ...prev.positions[field],
          [axis]: parseInt(value) || 0
        }
      }
    }));
  };

  const handlePolizaColumnChange = (column, value) => {
    setFormat(prev => ({
      ...prev,
      positions: {
        ...prev.positions,
        poliza_columns: {
          ...prev.positions.poliza_columns,
          [column]: { x: parseInt(value) || 0 }
        }
      }
    }));
  };

  const handlePageSettingChange = (setting, value) => {
    setFormat(prev => ({
      ...prev,
      [setting]: parseInt(value) || 0
    }));
  };

  const handlePageDimensionChange = (dimension, value) => {
    const dimensionValue = parseFloat(value);
    const calculatedValue = Math.round(dimensionValue / 0.25);

    setFormat((prev) => ({
      ...prev,
      [dimension]: calculatedValue
    }));
  };

  const handlePreviewTextChange = (field, value) => {
    setPreviewText(prev => ({
      ...prev,
      [field]: value
    }));
  };

  const handlePolizaStartChange = (value) => {
    setFormat(prev => ({
      ...prev,
      positions: {
        ...prev.positions,
        poliza_start: { y: parseInt(value) || 0 }
      }
    }));
  };

  const handlePolizaSpacingChange = (value) => {
    setFormat(prev => ({
      ...prev,
      positions: {
        ...prev.positions,
        poliza_spacing: parseInt(value) || 1
      }
    }));
  };

  const saveFormat = async () => {
    try {
      const response = await fetch('http://localhost:5000/api/printer/save-format', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ format }),
      });
      const data = await response.json();
      if (data.success) {
        alert('Formato guardado correctamente');
      } else {
        console.error('Error al guardar el formato:', data.error);
      }
    } catch (error) {
      console.error('Error al guardar el formato:', error);
    }
  };

  const testPrint = async () => {
    try {
      // Log para ver los campos de la póliza
      console.log("Campos de póliza en previewText:", 
        Object.entries(previewText)
          .filter(([key]) => key.startsWith('poliza_'))
          .reduce((acc, [key, value]) => ({ ...acc, [key]: value }), {})
      );
  
      const response = await fetch('http://localhost:5000/api/printer/test-format', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ previewText }),
      });
      const data = await response.json();
      if (data.success) {
        alert('Prueba de impresión enviada');
      } else {
        console.error('Error al realizar la prueba de impresión:', data.error);
      }
    } catch (error) {
      console.error('Error al realizar la prueba de impresión:', error);
    }
  };

  return (
    <div className="max-w-7xl mx-auto py-6 px-4 sm:px-6 lg:px-8">
      <div className="bg-white shadow rounded-lg p-6">
        <h2 className="text-lg font-medium text-gray-900 mb-4">Editor de Formato de Cheque</h2>
        
        {/* Configuración de la página en centímetros */}
        <div className="mb-4">
          <h3 className="font-medium mb-2">Configuración de Página (cm)</h3>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm text-gray-500">Ancho (cm)</label>
              <input
                type="number"
                min="5"
                value={(format.pageWidth * 0.25).toFixed(2)}
                onChange={(e) => handlePageDimensionChange('pageWidth', e.target.value)}
                className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm"
              />
            </div>
            <div>
              <label className="block text-sm text-gray-500">Alto (cm)</label>
              <input
                type="number"
                min="5"
                value={(format.pageHeight * 0.25).toFixed(2)}
                onChange={(e) => handlePageDimensionChange('pageHeight', e.target.value)}
                className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm"
              />
            </div>
          </div>
        </div>

        {/* Configuración de márgenes */}
        <div className="mb-4">
          <h3 className="font-medium mb-2">Configuración de Márgenes</h3>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm text-gray-500">Margen Izquierdo</label>
              <input
                type="number"
                min="0"
                value={format.marginLeft}
                onChange={(e) => handlePageSettingChange('marginLeft', e.target.value)}
                className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm"
              />
            </div>
            <div>
              <label className="block text-sm text-gray-500">Margen Superior</label>
              <input
                type="number"
                min="0"
                value={format.marginTop}
                onChange={(e) => handlePageSettingChange('marginTop', e.target.value)}
                className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm"
              />
            </div>
          </div>
        </div>

        {/* Configuración de campos del cheque */}
        <div className="grid grid-cols-1 gap-4 mb-6">
          <div className="border rounded p-4">
            <h3 className="font-medium mb-2">Campos del Cheque</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {['amount', 'amount_text', 'payee', 'date', 'account_number'].map((field) => (
                <div key={field} className="border rounded p-4">
                  <h4 className="font-medium mb-2 capitalize">{field.replace('_', ' ')}</h4>
                  <div className="flex space-x-4">
                    <div>
                      <label className="block text-sm text-gray-500">X</label>
                      <input
                        type="number"
                        min="0"
                        max="79"
                        value={format.positions[field].x}
                        onChange={(e) => handlePositionChange(field, 'x', e.target.value)}
                        className="mt-1 block w-20 rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-sm text-gray-500">Y</label>
                      <input
                        type="number"
                        min="0"
                        max="55"
                        value={format.positions[field].y}
                        onChange={(e) => handlePositionChange(field, 'y', e.target.value)}
                        className="mt-1 block w-20 rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm"
                      />
                    </div>
                    <div className="flex-1">
                      <label className="block text-sm text-gray-500">Texto de prueba</label>
                      <input
                        type="text"
                        value={previewText[field]}
                        onChange={(e) => handlePreviewTextChange(field, e.target.value)}
                        className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Configuración de la póliza */}
          <div className="border rounded p-4">
            <h3 className="font-medium mb-2">Configuración de Póliza</h3>
            
            {/* Configuración general de la póliza */}
            <div className="grid grid-cols-2 gap-4 mb-4">
              <div>
                <label className="block text-sm text-gray-500">Posición inicial Y</label>
                <input
                  type="number"
                  min="0"
                  max="55"
                  value={format.positions.poliza_start.y}
                  onChange={(e) => handlePolizaStartChange(e.target.value)}
                  className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm"
                />
              </div>
              <div>
                <label className="block text-sm text-gray-500">Espaciado entre líneas</label>
                <input
                  type="number"
                  min="1"
                  max="5"
                  value={format.positions.poliza_spacing}
                  onChange={(e) => handlePolizaSpacingChange(e.target.value)}
                  className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm"
                />
              </div>
            </div>

            {/* Configuración de columnas */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-4">
              {Object.entries(format.positions.poliza_columns).map(([column, pos]) => (
                <div key={column}>
                  <label className="block text-sm text-gray-500 capitalize">{column} - Posición X</label>
                  <input
                    type="number"
                    min="0"
                    max="79"
                    value={pos.x}
                    onChange={(e) => handlePolizaColumnChange(column, e.target.value)}
                    className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm"
                  />
                </div>
              ))}
            </div>

            {/* Datos de prueba de la póliza */}
            <div className="border-t pt-4">
              <h4 className="font-medium mb-2">Datos de Prueba</h4>
              {[1, 2, 3].map((lineNum) => (
                <div key={`poliza-line-${lineNum}`} className="grid grid-cols-4 gap-4 mb-4">
                  <div>
                    <label className="block text-sm text-gray-500">Cuenta {lineNum}</label>
                    <input
                      type="text"
                      value={previewText[`poliza_cuenta${lineNum}`]}
                      onChange={(e) => handlePreviewTextChange(`poliza_cuenta${lineNum}`, e.target.value)}
                      className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-sm text-gray-500">Descripción {lineNum}</label>
                    <input
                      type="text"
                      value={previewText[`poliza_desc${lineNum}`]}
                      onChange={(e) => handlePreviewTextChange(`poliza_desc${lineNum}`, e.target.value)}
                      className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-sm text-gray-500">Debe {lineNum}</label>
                    <input
                      type="text"
                      value={previewText[`poliza_debe${lineNum}`]}
                      onChange={(e) => handlePreviewTextChange(`poliza_debe${lineNum}`, e.target.value)}
                      className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-sm text-gray-500">Haber {lineNum}</label>
                    <input
                      type="text"
                      value={previewText[`poliza_haber${lineNum}`]}
                      onChange={(e) => handlePreviewTextChange(`poliza_haber${lineNum}`, e.target.value)}
                      className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Vista previa */}
        <div className="mb-6">
          <h3 className="font-medium mb-2">Vista Previa</h3>
          <div className="font-mono text-xs whitespace-pre bg-gray-100 p-4 rounded overflow-x-auto">
            {grid.map((row, i) => (
              <div key={i} className="flex">
                <span className="text-gray-400 w-8">{String(i).padStart(2, '0')}</span>
                <span>{row.join('')}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Botones de acción */}
        <div className="flex space-x-4">
          <button
            onClick={testPrint}
            className="inline-flex items-center px-4 py-2 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-green-600 hover:bg-green-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-green-500"
          >
            Imprimir Prueba
          </button>
          <button
            onClick={saveFormat}
            className="inline-flex items-center px-4 py-2 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500"
          >
            Guardar Formato
          </button>
        </div>
      </div>
    </div>
  );
};

export default CheckFormatEditor;