import { useState, useEffect } from 'react';
import axios from 'axios';
import './App.css';
import CheckFormatEditor from './CheckFormatEditor';
axios.defaults.withCredentials = true;
axios.defaults.headers.common['Content-Type'] = 'application/json';

function App() {
  const [selectedBank, setSelectedBank] = useState('all');
  const [checkNumberFilter, setCheckNumberFilter] = useState('');
  const [checks, setChecks] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [currentView, setCurrentView] = useState('main');
  const [printerConfig, setPrinterConfig] = useState({
    connection_type: 'USB',  
    printer_name: '',        
    port: 'COM1',            
    baudrate: 9600
  });
  const [dbConfig, setDbConfig] = useState({
    host: 'localhost',
    database: 'servicon' // Valor predeterminado del combo box
  });

  // Función para cargar la lista de cheques
  const fetchChecks = async () => {
    try {
      setLoading(true);
      const response = await axios.get('http://localhost:5000/api/checks');
      setChecks(response.data);
      setError(null);
    } catch (err) {
      setError('Error al cargar los cheques');
      console.error(err);
    } finally {
      setLoading(false);
    }
  };
 

  // Cargar configuración de impresora y base de datos al inicio
  useEffect(() => {
    const loadConfigs = async () => {
      try {
        const [printerRes, dbRes] = await Promise.all([
          axios.get('http://localhost:5000/api/config/load-printer'),
          axios.get('http://localhost:5000/api/config/load-database')
        ]);
        
        if (printerRes.data.success) setPrinterConfig(printerRes.data.config);
        if (dbRes.data.success) setDbConfig(dbRes.data.config);
        
      } catch (err) {
        console.error('Error al cargar configuraciones:', err);
      }
    };
  
    loadConfigs();
    fetchChecks();
  }, []);
  
  const handleSavePrinterConfig = async () => {
    try {
      const response = await axios.post('http://localhost:5000/api/config/printer', printerConfig);
      if (response.data.success) {
        alert('Configuración de impresora guardada correctamente');
      }
    } catch (err) {
      alert('Error al guardar la configuración de impresora');
      console.error(err);
    }
  };

  const handleSaveDbConfig = async () => {
    try {
      const response = await axios.post('http://localhost:5000/api/config/database', dbConfig);
      if (response.data.success) {
        alert('Configuración de base de datos guardada correctamente');
      }
    } catch (err) {
      alert('Error al guardar la configuración de base de datos');
      console.error(err);
    }
  };
  

  const handlePrintChecks = async () => {
    try {
      setLoading(true);
      const filteredChecks = checks.filter(check => 
        (selectedBank === 'all' || check.label === selectedBank) &&
        (checkNumberFilter === '' || check.numero_cheque.toString().includes(checkNumberFilter))
      );
      
      const response = await axios.post('http://localhost:5000/api/print', { 
        checks: filteredChecks 
      });
      
      if (response.data.success) {
        setChecks(response.data.updated_checks);
        alert('Cheques impresos correctamente');
      }
    } catch (err) {
      alert('Error al imprimir los cheques');
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <nav className="bg-white shadow-lg">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between h-16">
            <div className="flex items-center">
              <span className="text-xl font-semibold text-gray-800">
                Sistema de Impresión de Cheques
              </span>
            </div>
            <div className="flex items-center space-x-4">
              <button
                onClick={() => setCurrentView('main')}
                className={`px-3 py-2 rounded-md text-sm font-medium ${
                  currentView === 'main' ? 'bg-indigo-100 text-indigo-700' : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                Principal
              </button>
              <button
                onClick={() => setCurrentView('format')}
                className={`px-3 py-2 rounded-md text-sm font-medium ${
                  currentView === 'format' ? 'bg-indigo-100 text-indigo-700' : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                Editor de Formato
              </button>
            </div>
          </div>
        </div>
      </nav>

      <div className="max-w-7xl mx-auto py-6 sm:px-6 lg:px-8">
        {currentView === 'format' ? (
          <CheckFormatEditor />
        ) : (
          <div className="space-y-6">
            {/* Configuración de Impresora */}
            <div className="bg-white shadow-sm rounded-lg">
              <div className="px-4 py-5 sm:p-6">
                <h2 className="text-lg font-medium text-gray-900 mb-4">
                  Configuración de Impresora
                </h2>
                <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
                  <div>
                    <label className="block text-sm font-medium text-gray-700">
                      Tipo de Conexión
                    </label>
                    <select
                      value={printerConfig.connection_type}
                      onChange={(e) =>
                        setPrinterConfig({ ...printerConfig, connection_type: e.target.value })
                      }
                      className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm"
                    >
                      <option value="USB">USB</option>
                      <option value="COM">COM</option>
                    </select>
                  </div>

                  {printerConfig.connection_type === 'COM' ? (
                    <>
                      <div>
                        <label className="block text-sm font-medium text-gray-700">
                          Puerto COM
                        </label>
                        <input
                          type="text"
                          value={printerConfig.port}
                          onChange={(e) => setPrinterConfig({ ...printerConfig, port: e.target.value })}
                          className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700">
                          Baudrate
                        </label>
                        <input
                          type="number"
                          value={printerConfig.baudrate}
                          onChange={(e) =>
                            setPrinterConfig({ ...printerConfig, baudrate: parseInt(e.target.value, 10) })
                          }
                          className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm"
                        />
                      </div>
                    </>
                  ) : (
                    <div>
                      <label className="block text-sm font-medium text-gray-700">
                        Nombre de la Impresora USB
                      </label>
                      <input
                        type="text"
                        value={printerConfig.printer_name}
                        onChange={(e) => setPrinterConfig({ ...printerConfig, printer_name: e.target.value })}
                        className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm"
                      />
                    </div>
                  )}
                </div>
                <div className="mt-4 flex space-x-3">
                  <button
                    onClick={handleSavePrinterConfig}
                    className="inline-flex items-center px-4 py-2 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500"
                  >
                    Guardar Configuración
                  </button>
                </div>
              </div>
            </div>

            {/* Configuración de Base de Datos */}
            <div className="bg-white shadow-sm rounded-lg">
              <div className="px-4 py-5 sm:p-6">
                <h2 className="text-lg font-medium text-gray-900 mb-4">
                  Configuración de Base de Datos
                </h2>
                <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
                  <div>
                    <label className="block text-sm font-medium text-gray-700">
                      Host
                    </label>
                    <input
                      type="text"
                      value={dbConfig.host}
                      onChange={(e) => setDbConfig({ ...dbConfig, host: e.target.value })}
                      className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700">
                      Base de Datos
                    </label>
                    <select
                      value={dbConfig.database}
                      onChange={(e) => setDbConfig({ ...dbConfig, database: e.target.value })}
                      className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm"
                    >
                      <option value="servicon">SERVICON</option>
                      <option value="fumsersa">FUMSERSA</option>
                      <option value="servisolutions">SERVISOLUTIONS</option>
                      <option value="cheques_db">cheques_db</option>
                    </select>
                  </div>
                </div>
                <div className="mt-4">
                  <button
                    onClick={handleSaveDbConfig}
                    className="inline-flex items-center px-4 py-2 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500"
                  >
                    Guardar Configuración
                  </button>
                </div>
              </div>
            </div>

            {/* Lista de Cheques */}
            <div className="bg-white shadow-sm rounded-lg">
              <div className="px-4 py-5 sm:p-6">
                <div className="flex justify-between items-center mb-4">
                  <h2 className="text-lg font-medium text-gray-900">
                    Cheques Pendientes
                  </h2>
                  <button
                    onClick={fetchChecks} // Llama a la función de actualización
                    disabled={loading}
                    className="inline-flex items-center px-4 py-2 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500"
                  >
                    {loading ? 'Cargando...' : 'Actualizar Lista'}
                  </button>
                </div>

                <div className="mb-4 flex space-x-4">
  <div>
    <label className="block text-sm font-medium text-gray-700">
      Filtrar por Banco
    </label>
    <select
      value={selectedBank}
      onChange={(e) => setSelectedBank(e.target.value)}
      className="mt-1 block w-64 rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm"
    >
      <option value="all">Todos los bancos</option>
      {[...new Set(checks.map(check => check.label))].map(bank => (
        <option key={bank} value={bank}>{bank}</option>
      ))}
    </select>
  </div>

  <div>
    <label className="block text-sm font-medium text-gray-700">
      Buscar por Número de Cheque
    </label>
    <input
      type="text"
      value={checkNumberFilter}
      onChange={(e) => setCheckNumberFilter(e.target.value)}
      placeholder="Ingrese número de cheque"
      className="mt-1 block w-64 rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm"
    />
  </div>
</div>


                {error && (
                  <div className="rounded-md bg-red-50 p-4 mb-4">
                    <div className="flex">
                      <div className="ml-3">
                        <h3 className="text-sm font-medium text-red-800">
                          {error}
                        </h3>
                      </div>
                    </div>
                  </div>
                )}

                <div className="mt-4 flex flex-col">
                  <div className="-my-2 -mx-4 overflow-x-auto sm:-mx-6 lg:-mx-8">
                    <div className="inline-block min-w-full py-2 align-middle md:px-6 lg:px-8">
                      <div className="overflow-hidden shadow ring-1 ring-black ring-opacity-5 md:rounded-lg">
                        <table className="min-w-full divide-y divide-gray-300">
                          <thead className="bg-gray-50">
                            <tr>
                              <th className="py-3.5 pl-4 pr-3 text-left text-sm font-semibold text-gray-900">Número Cheque</th>
                              <th className="px-3 py-3.5 text-left text-sm font-semibold text-gray-900">Banco</th>
                              <th className="px-3 py-3.5 text-left text-sm font-semibold text-gray-900">Beneficiario</th>
                              <th className="px-3 py-3.5 text-left text-sm font-semibold text-gray-900">Monto</th>
                              <th className="px-3 py-3.5 text-left text-sm font-semibold text-gray-900">Fecha</th>
                         
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-gray-200 bg-white">
                          {checks
  .filter(check => (
    (selectedBank === 'all' || check.label === selectedBank) &&
    (checkNumberFilter === '' || check.numero_cheque.toString().includes(checkNumberFilter))
  ))
  .map((check) => (
    <tr key={check.numero_cheque}>
      <td className="whitespace-nowrap py-4 pl-4 pr-3 text-sm font-medium text-gray-900">
        {check.numero_cheque}
      </td>
      <td className="whitespace-nowrap px-3 py-4 text-sm text-gray-500">
        {check.label}
      </td>
      <td className="whitespace-nowrap px-3 py-4 text-sm text-gray-500">
        {check.beneficiario_nombre}
      </td>
      <td className="whitespace-nowrap px-3 py-4 text-sm text-gray-500">
  {Number(check.monto).toLocaleString('en-US', { 
    minimumFractionDigits: 2, 
    maximumFractionDigits: 2 
  })}
</td>
      <td className="whitespace-nowrap px-3 py-4 text-sm text-gray-500">
        {new Date(check.fecha).toLocaleDateString()}
      </td>
    </tr>
  ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                </div>

                {checks.length > 0 && (
                  <div className="mt-4">
                    <button
                      onClick={handlePrintChecks}
                      disabled={loading}
                      className="inline-flex items-center px-4 py-2 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-green-600 hover:bg-green-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-green-500"
                    >
                      {loading ? 'Imprimiendo...' : 'Imprimir Cheques'}
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default App;
