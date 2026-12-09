"use client";

import { useState, useRef } from 'react';
import { Upload, Download, CheckCircle2, AlertCircle } from 'lucide-react';
import * as XLSX from 'xlsx';
import { supabase } from '@/lib/supabase';
import { useToast } from '@/context/ToastContext';
import { useAgenda } from '@/context/AgendaContext';
import { AgendaEvent } from '@/lib/mock-data';

interface GastosImportProps {
  filteredEvents?: AgendaEvent[];
  filterLabel?: string;
}

export default function GastosImport({ filteredEvents, filterLabel }: GastosImportProps) {
  const [isUploading, setIsUploading] = useState(false);
  const [importStatus, setImportStatus] = useState<{ type: 'idle' | 'success' | 'error'; message: string }>({
    type: 'idle',
    message: ''
  });
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { showToast } = useToast();
  const { events: allEvents, fetchData } = useAgenda();

  // Usa los eventos filtrados si se pasan desde GastosSection; si no, filtra los válidos globalmente
  const targetEvents = (filteredEvents ?? allEvents).filter(
    ev => ev.type === 'Agencia Móvil' || ev.type === 'Unidad Móvil'
  );

  const handleDownloadTemplate = () => {
    if (targetEvents.length === 0) {
      showToast('No hay operativos válidos (Agencia Móvil o Unidad Móvil) con los filtros actuales.', 'error');
      return;
    }

    // Ordenar cronológicamente (ascendente) para llenar fácilmente en orden
    const chronologicalEvents = [...targetEvents].sort((a, b) => {
      if (!a.startDate) return 1;
      if (!b.startDate) return -1;
      return a.startDate.localeCompare(b.startDate);
    });

    const exportData = chronologicalEvents.map(ev => {
      const g = ev.gastos;
      const alimentacion = g?.alimentacionBs ?? 0;
      const hospedaje = g?.hospedajeBs ?? 0;
      const transporte = g?.transporteBs ?? 0;
      const soporte = g?.soporteTecnicoBs ?? 0;
      const banca = g?.bancaElectronicaBs ?? 0;
      const tributarios = g?.gastosTributariosBs ?? 0;
      const conductor = g?.conductorAyudanteBs ?? 0;
      const mantenimiento = g?.mantenimientoLimpiezaBs ?? 0;
      const combustible = g?.gastoCombustibleBs ?? 0;
      const distancia = g?.distanciaKm ?? 0;
      const tasa = g?.tasaBcv ?? 0;
      const totalBs =
        alimentacion +
        hospedaje +
        transporte +
        soporte +
        banca +
        tributarios +
        conductor +
        mantenimiento +
        combustible;
      const totalUsd = tasa > 0 ? Number((totalBs / tasa).toFixed(2)) : 0;

      return {
        'ID del Evento (NO MODIFICAR)': ev.id,
        'Fecha': ev.startDate || '',
        'Tipo de Unidad': ev.type || '',
        'Nombre del Evento / Empresa': ev.eventName || '',
        'Código Agencia': ev.agencyCode || '',
        'Alimentación (Bs)': alimentacion,
        'Hospedaje (Bs)': hospedaje,
        'Transporte (Bs)': transporte,
        'Soporte Técnico (Bs)': soporte,
        'Banca Electrónica (Bs)': banca,
        'Gastos Tributarios (Bs)': tributarios,
        'Conductor y Ayudante (Bs)': conductor,
        'Mantenimiento (Bs)': mantenimiento,
        'Combustible (Bs)': combustible,
        'Distancia (Km)': distancia,
        'Tasa BCV (Bs/USD)': tasa,
        'Estado (Pendiente/En Revisión/Convalidado)': g?.estado || 'Pendiente',
        'Total Gastos (Bs) [AUTO]': totalBs,
        'Total Estimado (USD) [AUTO]': totalUsd
      };
    });

    const ws = XLSX.utils.json_to_sheet(exportData);

    // Agregar fórmulas reales de Excel en columnas R (Total Bs) y S (Total USD) + formato numérico #,##0.00
    const numericCols = ['F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O', 'P', 'R', 'S'];
    for (let i = 0; i < chronologicalEvents.length; i++) {
      const rowNum = i + 2; // Fila 1 es cabecera
      const cellTotalBs = `R${rowNum}`;
      const cellTotalUsd = `S${rowNum}`;

      ws[cellTotalBs] = {
        t: 'n',
        f: `SUM(F${rowNum}:N${rowNum})`,
        v: exportData[i]['Total Gastos (Bs) [AUTO]'],
        z: '#,##0.00'
      };
      ws[cellTotalUsd] = {
        t: 'n',
        f: `IF(P${rowNum}>0,ROUND(R${rowNum}/P${rowNum},2),0)`,
        v: exportData[i]['Total Estimado (USD) [AUTO]'],
        z: '#,##0.00'
      };

      numericCols.forEach(col => {
        const ref = `${col}${rowNum}`;
        if (ws[ref]) {
          ws[ref].z = '#,##0.00';
        }
      });
    }

    // Ajustar anchos de columna para lectura clara inmediata
    ws['!cols'] = [
      { wch: 38 }, // A: ID del Evento
      { wch: 13 }, // B: Fecha
      { wch: 16 }, // C: Tipo de Unidad
      { wch: 34 }, // D: Nombre del Evento
      { wch: 24 }, // E: Código Agencia
      { wch: 18 }, // F: Alimentación
      { wch: 16 }, // G: Hospedaje
      { wch: 16 }, // H: Transporte
      { wch: 20 }, // I: Soporte Técnico
      { wch: 22 }, // J: Banca Electrónica
      { wch: 22 }, // K: Gastos Tributarios
      { wch: 24 }, // L: Conductor y Ayudante
      { wch: 19 }, // M: Mantenimiento
      { wch: 17 }, // N: Combustible
      { wch: 15 }, // O: Distancia (Km)
      { wch: 18 }, // P: Tasa BCV
      { wch: 24 }, // Q: Estado
      { wch: 24 }, // R: Total Gastos (Bs) [AUTO]
      { wch: 25 }  // S: Total Estimado (USD) [AUTO]
    ];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Gastos');

    // Hoja auxiliar de instrucciones claras para evitar confusión con montos
    const instructionsData = [
      { 'Guía Práctica de Carga de Gastos': '1. NO modifique ni elimine la columna A ("ID del Evento (NO MODIFICAR)"). Permite cruzar cada fila con su operativo.' },
      { 'Guía Práctica de Carga de Gastos': '2. Todos los rubros de gastos (columnas F hasta N) se ingresan en BOLÍVARES (Bs.). No escriba "Bs" ni "$", solo el número.' },
      { 'Guía Práctica de Carga de Gastos': '3. Decimales: puede usar coma o punto según su Excel (ej: 1250,50 o 1250.50). El sistema los interpreta automáticamente.' },
      { 'Guía Práctica de Carga de Gastos': '4. Tasa BCV (columna P): OBLIGATORIA siempre que la fila tenga algún gasto > 0 (ej: 45,25). Se usa para calcular el Total en USD.' },
      { 'Guía Práctica de Carga de Gastos': '5. Las columnas R y S ("Total Gastos (Bs) [AUTO]" y "Total Estimado (USD) [AUTO]") tienen fórmulas automáticas para que verifique sus totales antes de subir.' },
      { 'Guía Práctica de Carga de Gastos': '6. Filas en cero: si deja un operativo sin llenar (todo en 0) y no tenía gastos previos, el sistema lo omitirá automáticamente sin marcarlo como registrado.' },
      { 'Guía Práctica de Carga de Gastos': '7. Estado válido (columna Q): Pendiente, En Revisión o Convalidado.' },
      { 'Guía Práctica de Carga de Gastos': `8. Filtro aplicado al descargar: ${filterLabel || 'Todos los operativos'} (${chronologicalEvents.length} operativos).` }
    ];
    const wsInstructions = XLSX.utils.json_to_sheet(instructionsData);
    wsInstructions['!cols'] = [{ wch: 118 }];
    XLSX.utils.book_append_sheet(wb, wsInstructions, 'Instrucciones');

    const safeSuffix = filterLabel
      ? filterLabel
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/[^a-zA-Z0-9_-]+/g, '_')
          .replace(/^_+|_+$/g, '')
      : 'BNC';

    XLSX.writeFile(wb, `Plantilla_Gastos_${safeSuffix || 'BNC'}.xlsx`);
    showToast(`Plantilla de gastos descargada (${chronologicalEvents.length} operativos)`, 'success');
  };

  const parseNumber = (val: any): number => {
    if (val === null || val === undefined || val === '') return 0;
    if (typeof val === 'number') return isNaN(val) ? 0 : val;

    let str = String(val).trim().replace(/[^\d.,-]/g, '');
    if (!str) return 0;

    if (str.includes(',') && str.includes('.')) {
      if (str.lastIndexOf(',') > str.lastIndexOf('.')) {
        // Formato venezolano/europeo: 1.250,50
        str = str.replace(/\./g, '').replace(',', '.');
      } else {
        // Formato inglés: 1,250.50
        str = str.replace(/,/g, '');
      }
    } else if (str.includes(',')) {
      const parts = str.split(',');
      // Si hay una sola coma y 1-2 dígitos después, es decimal (ej. 36,50 o 45,2)
      if (parts.length === 2 && parts[1].length <= 2) {
        str = str.replace(',', '.');
      } else {
        str = str.replace(/,/g, '');
      }
    }

    const parsed = Number(str);
    return isNaN(parsed) ? 0 : parsed;
  };

  const normalizeStatus = (raw: any): 'Pendiente' | 'En Revisión' | 'Convalidado' => {
    const val = String(raw || '').trim().toLowerCase();
    if (val.includes('convalid')) return 'Convalidado';
    if (val.includes('revisi')) return 'En Revisión';
    return 'Pendiente';
  };

  const processFile = async (file: File) => {
    setIsUploading(true);
    setImportStatus({ type: 'idle', message: '' });

    try {
      const data = await file.arrayBuffer();
      const workbook = XLSX.read(data);
      const targetSheetName =
        workbook.SheetNames.find(name => name.toLowerCase() === 'gastos') || workbook.SheetNames[0];
      const worksheet = workbook.Sheets[targetSheetName];

      const jsonData = XLSX.utils.sheet_to_json(worksheet) as any[];

      if (jsonData.length === 0) {
        throw new Error('El archivo está vacío.');
      }

      const existingGastosMap = new Map<string, boolean>();
      allEvents.forEach(ev => {
        if (ev.gastos) existingGastosMap.set(ev.id, true);
      });

      const parsedRecords: any[] = [];
      const errors: string[] = [];
      let skippedEmptyRows = 0;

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
        const rowNumber = index + 2;
        try {
          const idKey = findKey(row, [k => k.includes('id del evento'), k => k === 'id']);
          const id = idKey ? row[idKey]?.toString().trim() : '';

          if (!id) {
            throw new Error('El ID del Evento es obligatorio.');
          }

          const nameKey = findKey(row, [k => k.includes('nombre del evento')]);
          const eventLabel = nameKey && row[nameKey] ? ` (${row[nameKey]})` : '';

          const alimentacionKey = findKey(row, [k => k.includes('alimentaci')]);
          const hospedajeKey = findKey(row, [k => k.includes('hospedaje')]);
          const transporteKey = findKey(row, [k => k.includes('transporte')]);
          const soporteKey = findKey(row, [k => k.includes('soporte')]);
          const bancaKey = findKey(row, [k => k.includes('banca')]);
          const tributariosKey = findKey(row, [k => k.includes('tributarios')]);
          const conductorKey = findKey(row, [k => k.includes('conductor')]);
          const mantenimientoKey = findKey(row, [k => k.includes('mantenimiento')]);
          const combustibleKey = findKey(row, [k => k.includes('combustible')]);
          const distanciaKey = findKey(row, [k => k.includes('distancia') || k.includes('km')]);
          const tasaKey = findKey(row, [k => k.includes('tasa bcv') || k.includes('tasa_bcv')]);
          const estadoKey = findKey(row, [k => k.includes('estado')]);

          const alimentacionBs = alimentacionKey ? parseNumber(row[alimentacionKey]) : 0;
          const hospedajeBs = hospedajeKey ? parseNumber(row[hospedajeKey]) : 0;
          const transporteBs = transporteKey ? parseNumber(row[transporteKey]) : 0;
          const soporteTecnicoBs = soporteKey ? parseNumber(row[soporteKey]) : 0;
          const bancaElectronicaBs = bancaKey ? parseNumber(row[bancaKey]) : 0;
          const gastosTributariosBs = tributariosKey ? parseNumber(row[tributariosKey]) : 0;
          const conductorAyudanteBs = conductorKey ? parseNumber(row[conductorKey]) : 0;
          const mantenimientoLimpiezaBs = mantenimientoKey ? parseNumber(row[mantenimientoKey]) : 0;
          const gastoCombustibleBs = combustibleKey ? parseNumber(row[combustibleKey]) : 0;
          const distanciaKm = distanciaKey ? parseNumber(row[distanciaKey]) : 0;
          const tasaBcv = tasaKey ? parseNumber(row[tasaKey]) : 0;

          const totalBs =
            alimentacionBs +
            hospedajeBs +
            transporteBs +
            soporteTecnicoBs +
            bancaElectronicaBs +
            gastosTributariosBs +
            conductorAyudanteBs +
            mantenimientoLimpiezaBs +
            gastoCombustibleBs;

          // Si la fila está totalmente en cero y no tenía gastos previos, omitirla para no crear falsos registros
          if (totalBs === 0 && distanciaKm === 0 && tasaBcv === 0 && !existingGastosMap.get(id)) {
            skippedEmptyRows++;
            continue;
          }

          // Validar Tasa BCV obligatoria cuando existen gastos en Bs
          if (totalBs > 0 && tasaBcv <= 0) {
            throw new Error(
              `Tiene gastos por Bs. ${totalBs.toLocaleString('es-VE')} pero falta la Tasa BCV${eventLabel}.`
            );
          }

          const totalUsd = tasaBcv > 0 ? Number((totalBs / tasaBcv).toFixed(2)) : 0;

          const record: Record<string, any> = {
            event_id: id,
            alimentacion_bs: alimentacionBs,
            hospedaje_bs: hospedajeBs,
            transporte_bs: transporteBs,
            soporte_tecnico_bs: soporteTecnicoBs,
            banca_electronica_bs: bancaElectronicaBs,
            gastos_tributarios_bs: gastosTributariosBs,
            conductor_ayudante_bs: conductorAyudanteBs,
            mantenimiento_limpieza_bs: mantenimientoLimpiezaBs,
            tasa_bcv: tasaBcv,
            total_usd: totalUsd,
            status: estadoKey ? normalizeStatus(row[estadoKey]) : 'Pendiente',
            updated_at: new Date().toISOString()
          };

          if (combustibleKey !== undefined) record.gasto_combustible_bs = gastoCombustibleBs;
          if (distanciaKey !== undefined) record.distancia_km = distanciaKm;

          parsedRecords.push(record);
        } catch (err: any) {
          const errMsg = `Fila ${rowNumber}: ${err.message}`;
          console.error(errMsg, row);
          errors.push(errMsg);
        }
      }

      if (errors.length > 0 && parsedRecords.length === 0) {
        throw new Error(errors.slice(0, 3).join(' | '));
      }

      if (parsedRecords.length === 0) {
        throw new Error(
          skippedEmptyRows > 0
            ? `Todas las filas (${skippedEmptyRows}) estaban en 0. Ingrese montos antes de importar.`
            : 'No se encontraron filas válidas para procesar.'
        );
      }

      const { error } = await supabase
        .from('event_expenses')
        .upsert(parsedRecords as any, { onConflict: 'event_id' });

      if (error) {
        throw new Error(error.message || JSON.stringify(error));
      }

      await fetchData();

      const skippedMsg = skippedEmptyRows > 0 ? ` (${skippedEmptyRows} en 0 omitidas)` : '';
      const warningMsg = errors.length > 0 ? ` · ${errors.length} fila(s) con error de tasa` : '';
      const finalMsg = `${parsedRecords.length} gastos actualizados${skippedMsg}${warningMsg}`;

      setImportStatus({
        type: errors.length > 0 ? 'error' : 'success',
        message: errors.length > 0 ? `${finalMsg}: ${errors[0]}` : finalMsg
      });
      showToast(finalMsg, errors.length > 0 ? 'info' : 'success');

      if (fileInputRef.current) fileInputRef.current.value = '';
    } catch (err: any) {
      console.error('Error en processFile (Gastos):', err);
      setImportStatus({
        type: 'error',
        message: err.message || 'Error procesando el archivo.'
      });
      showToast(err.message || 'Error al importar gastos', 'error');
    } finally {
      setIsUploading(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.name.match(/\.(xlsx|xls)$/)) {
      setImportStatus({ type: 'error', message: 'Por favor selecciona un Excel (.xlsx o .xls)' });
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
          title={`Descargar plantilla con los ${targetEvents.length} operativos filtrados`}
        >
          <Download className="w-4 h-4 text-[#FE5000]" />
          <span className="hidden sm:inline">Plantilla ({targetEvents.length})</span>
        </button>

        <button
          onClick={() => fileInputRef.current?.click()}
          disabled={isUploading}
          className="flex items-center justify-center px-4 bg-[#FE5000] text-white hover:bg-[#e04700] transition-colors disabled:opacity-50 text-sm font-medium gap-2"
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
          className="hidden lg:flex items-center gap-1.5 text-xs font-medium text-red-600 bg-red-50 px-2 py-1.5 rounded-lg border border-red-100 max-w-[180px] truncate"
          title={importStatus.message}
        >
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          {importStatus.message}
        </span>
      )}
    </div>
  );
}
