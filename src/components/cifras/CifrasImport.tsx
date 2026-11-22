"use client";

import { useState, useRef } from 'react';
import { Upload, Download, CheckCircle2, AlertCircle } from 'lucide-react';
import * as XLSX from 'xlsx';
import { supabase } from '@/lib/supabase';
import { useToast } from '@/context/ToastContext';
import { useAgenda } from '@/context/AgendaContext';
import { AgendaEvent } from '@/lib/mock-data';

interface CifrasImportProps {
  filteredEvents?: AgendaEvent[];
  filterLabel?: string;
}

export default function CifrasImport({ filteredEvents, filterLabel }: CifrasImportProps) {
  const [isUploading, setIsUploading] = useState(false);
  const [importStatus, setImportStatus] = useState<{ type: 'idle' | 'success' | 'error'; message: string }>({
    type: 'idle',
    message: ''
  });
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { showToast } = useToast();
  const { events: allEvents, fetchData } = useAgenda();

  // Usa los eventos filtrados si se proporcionan; si no, usa todos los eventos
  const targetEvents = filteredEvents ?? allEvents;

  const handleDownloadTemplate = () => {
    if (targetEvents.length === 0) {
      showToast('No hay eventos con los filtros actuales para exportar la plantilla.', 'error');
      return;
    }

    // Ordenar cronológicamente (ascendente) para facilitar el llenado en Excel
    const chronologicalEvents = [...targetEvents].sort((a, b) => {
      if (!a.startDate) return 1;
      if (!b.startDate) return -1;
      return a.startDate.localeCompare(b.startDate);
    });

    const exportData = chronologicalEvents.map(ev => ({
      'ID del Evento (NO MODIFICAR)': ev.id,
      'Fecha': ev.startDate || '',
      'Tipo de Unidad': ev.type || '',
      'Nombre del Evento / Empresa': ev.eventName || '',
      'Código Agencia': ev.agencyCode || '',
      'Cuentas Abiertas': ev.cifras?.cuentasAbiertas ?? 0,
      'Tarjetas de Débito (TDD)': ev.cifras?.tdd ?? 0,
      'Otras Operaciones / Reclamos': ev.cifras?.reclamos ?? 0,
      'Venta POS': ev.cifras?.ventaPos ?? 0,
      'ATM Consultas': ev.cifras?.atmConsultas ?? 0,
      'ATM Retiros': ev.cifras?.atmRetiros ?? 0,
      'ATM Cambio Clave': ev.cifras?.atmCambioClave ?? 0
    }));

    const ws = XLSX.utils.json_to_sheet(exportData);

    // Ajustar anchos de columnas para lectura inmediata en Excel
    ws['!cols'] = [
      { wch: 38 }, // ID del Evento
      { wch: 13 }, // Fecha
      { wch: 18 }, // Tipo de Unidad
      { wch: 34 }, // Nombre del Evento
      { wch: 24 }, // Código Agencia
      { wch: 17 }, // Cuentas Abiertas
      { wch: 22 }, // TDD
      { wch: 26 }, // Otras Operaciones / Reclamos
      { wch: 13 }, // Venta POS
      { wch: 15 }, // ATM Consultas
      { wch: 13 }, // ATM Retiros
      { wch: 18 }  // ATM Cambio Clave
    ];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Cifras');

    // Hoja auxiliar con instrucciones claras
    const instructionsData = [
      { 'Instrucciones de Uso': '1. NO modifique ni elimine la columna "ID del Evento (NO MODIFICAR)". Se usa para vincular cada fila con su operativo.' },
      { 'Instrucciones de Uso': '2. Complete únicamente las columnas numéricas de cifras operativas (Cuentas Abiertas, TDD, Otras Operaciones, Venta POS y ATM).' },
      { 'Instrucciones de Uso': '3. Ingrese valores numéricos enteros limpios (sin textos ni símbolos).' },
      { 'Instrucciones de Uso': '4. Puede eliminar filas de eventos que no desee actualizar; solo se procesarán las filas presentes en la hoja "Cifras".' },
      { 'Instrucciones de Uso': `5. Filtro aplicado al exportar: ${filterLabel || 'Todos los eventos'} (${chronologicalEvents.length} eventos).` }
    ];
    const wsInstructions = XLSX.utils.json_to_sheet(instructionsData);
    wsInstructions['!cols'] = [{ wch: 110 }];
    XLSX.utils.book_append_sheet(wb, wsInstructions, 'Instrucciones');

    const safeSuffix = filterLabel
      ? filterLabel
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/[^a-zA-Z0-9_-]+/g, '_')
          .replace(/^_+|_+$/g, '')
      : 'BNC';

    const filename = `Plantilla_Cifras_${safeSuffix || 'BNC'}.xlsx`;
    XLSX.writeFile(wb, filename);
    showToast(`Plantilla descargada (${chronologicalEvents.length} eventos)`, 'success');
  };

  const parseNumber = (val: any): number => {
    if (val === null || val === undefined || val === '') return 0;
    if (typeof val === 'number') return isNaN(val) ? 0 : val;

    let str = String(val).trim().replace(/[^\d.,-]/g, '');
    if (!str) return 0;

    // Si tiene tanto coma como punto, detectar cuál es el separador decimal (el último)
    if (str.includes(',') && str.includes('.')) {
      if (str.lastIndexOf(',') > str.lastIndexOf('.')) {
        str = str.replace(/\./g, '').replace(',', '.');
      } else {
        str = str.replace(/,/g, '');
      }
    } else if (str.includes(',')) {
      const parts = str.split(',');
      // Si la parte después de la coma tiene 1 o 2 dígitos, suele ser decimal; si tiene 3, miles
      if (parts.length === 2 && parts[1].length <= 2) {
        str = str.replace(',', '.');
      } else {
        str = str.replace(/,/g, '');
      }
    }

    const parsed = Number(str);
    return isNaN(parsed) ? 0 : parsed;
  };

  const processFile = async (file: File) => {
    setIsUploading(true);
    setImportStatus({ type: 'idle', message: '' });

    try {
      const data = await file.arrayBuffer();
      const workbook = XLSX.read(data);
      const targetSheetName =
        workbook.SheetNames.find(name => name.toLowerCase() === 'cifras') || workbook.SheetNames[0];
      const worksheet = workbook.Sheets[targetSheetName];

      const jsonData = XLSX.utils.sheet_to_json(worksheet) as any[];

      if (jsonData.length === 0) {
        throw new Error('El archivo está vacío.');
      }

      const parsedOperativas: any[] = [];
      const errors: string[] = [];

      const findKey = (row: Record<string, any>, matchers: ((k: string) => boolean)[]) => {
        const keys = Object.keys(row);
        for (const matcher of matchers) {
          const found = keys.find(k => matcher(k.toLowerCase().trim()));
          if (found) return found;
        }
        return undefined;
      };

      for (let index = 0; index < jsonData.length; index++) {
        const row = jsonData[index];
        try {
          const idKey = findKey(row, [k => k.includes('id del evento'), k => k === 'id']);
          const id = idKey ? row[idKey]?.toString().trim() : '';

          if (!id) {
            throw new Error('El ID del Evento es obligatorio para cruzar los datos.');
          }

          const cuentasKey = findKey(row, [k => k.includes('cuentas')]);
          const tddKey = findKey(row, [k => k.includes('tarjetas') || k.includes('tdd')]);
          const reclamosKey = findKey(row, [k => k.includes('reclamos') || k.includes('otras operaciones')]);
          const ventaPosKey = findKey(row, [k => k.includes('venta pos') || k.includes('venta_pos') || k === 'pos']);
          const atmConsultasKey = findKey(row, [k => k.includes('atm consultas') || k.includes('atm_consultas')]);
          const atmRetirosKey = findKey(row, [k => k.includes('atm retiros') || k.includes('atm_retiros')]);
          const atmCambioClaveKey = findKey(row, [k => k.includes('cambio clave') || k.includes('atm_cambio_clave')]);

          const opRecord: Record<string, any> = {
            event_id: id,
            cuentas_abiertas: cuentasKey ? parseNumber(row[cuentasKey]) : 0,
            tdd: tddKey ? parseNumber(row[tddKey]) : 0,
            reclamos: reclamosKey ? parseNumber(row[reclamosKey]) : 0,
            updated_at: new Date().toISOString()
          };

          if (ventaPosKey !== undefined) opRecord.venta_pos = parseNumber(row[ventaPosKey]);
          if (atmConsultasKey !== undefined) opRecord.atm_consultas = parseNumber(row[atmConsultasKey]);
          if (atmRetirosKey !== undefined) opRecord.atm_retiros = parseNumber(row[atmRetirosKey]);
          if (atmCambioClaveKey !== undefined) opRecord.atm_cambio_clave = parseNumber(row[atmCambioClaveKey]);

          parsedOperativas.push(opRecord);
        } catch (err: any) {
          const errMsg = `Fila ${index + 2}: ${err.message}`;
          console.error(errMsg, row);
          errors.push(errMsg);
        }
      }

      if (parsedOperativas.length === 0) {
        throw new Error(`No se pudo procesar ninguna cifra. Errores: ${errors.join(' | ')}`);
      }

      const { error: errorOp } = await supabase
        .from('cifras_operativas')
        .upsert(parsedOperativas as any, { onConflict: 'event_id' });
      if (errorOp) throw new Error(errorOp.message || JSON.stringify(errorOp));

      // Refrescar el estado global
      await fetchData();

      setImportStatus({
        type: 'success',
        message: `Se actualizaron las cifras de ${parsedOperativas.length} eventos.`
      });
      showToast(`${parsedOperativas.length} cifras procesadas exitosamente`, 'success');

      if (fileInputRef.current) fileInputRef.current.value = '';
    } catch (err: any) {
      console.error('Error capturado en processFile (Cifras):', err);
      setImportStatus({
        type: 'error',
        message: err.message || 'Error procesando el archivo Excel.'
      });
      showToast('Error al importar cifras', 'error');
    } finally {
      setIsUploading(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.name.match(/\.(xlsx|xls)$/)) {
      setImportStatus({ type: 'error', message: 'Por favor selecciona un archivo Excel (.xlsx o .xls)' });
      return;
    }

    processFile(file);
  };

  return (
    <div className="flex items-center gap-3">
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileChange}
        accept=".xlsx, .xls"
        className="hidden"
      />

      <div className="flex bg-white border border-gray-200 rounded-xl shadow-sm overflow-hidden h-10">
        <button
          onClick={handleDownloadTemplate}
          className="flex items-center justify-center px-4 hover:bg-gray-50 border-r border-gray-200 transition-colors text-gray-700 font-medium text-sm gap-2"
          title={`Descargar plantilla con los ${targetEvents.length} eventos filtrados`}
        >
          <Download className="w-4 h-4 text-[#00205B]" />
          <span className="hidden sm:inline">
            Plantilla ({targetEvents.length})
          </span>
        </button>

        <button
          onClick={() => fileInputRef.current?.click()}
          disabled={isUploading}
          className="flex items-center justify-center px-4 bg-[#00205B] text-white hover:bg-[#001740] transition-colors disabled:opacity-50 text-sm font-medium gap-2"
        >
          <Upload className="w-4 h-4" />
          <span className="hidden sm:inline">{isUploading ? 'Procesando...' : 'Importar'}</span>
        </button>
      </div>

      {importStatus.type === 'success' && (
        <span
          className="hidden lg:flex items-center gap-1.5 text-xs font-medium text-green-600 bg-green-50 px-2 py-1.5 rounded-lg border border-green-100"
          title={importStatus.message}
        >
          <CheckCircle2 className="w-4 h-4" />
          Actualizado
        </span>
      )}
      {importStatus.type === 'error' && (
        <span
          className="hidden lg:flex items-center gap-1.5 text-xs font-medium text-red-600 bg-red-50 px-2 py-1.5 rounded-lg border border-red-100 max-w-[150px] truncate"
          title={importStatus.message}
        >
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          Error
        </span>
      )}
    </div>
  );
}
